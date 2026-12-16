import type { StaffUser } from "@musikids/contracts/staff/auth";
import type { Instrument, Level, Tone } from "@musikids/contracts/staff/common";
import type { Profile } from "@musikids/contracts/student/contracts";
import type { Queryable } from "@musikids/service-kit/db";

/* ---------- Comptes adultes ---------- */

export interface StaffProfile {
  firstName: string;
  lastName: string;
  displayName: string;
  school: string;
  tone: Tone;
  notifications: StaffUser["notifications"];
  twoFactorRequired: boolean;
  /** Nom complet affiché dans la liste des enseignants (12.1). */
  name: string;
  lastLogin: number | null;
  /** Compteurs affichés pour les comptes sans classe réelle (démo). */
  seedClasses: number;
  seedStudents: number;
}

export interface StaffRow {
  id: string;
  email: string;
  role: "teacher" | "admin";
  status: "active" | "invited" | "suspended" | "deleted";
  passwordHash: string | null;
  totpSecret: string | null;
  totpPending: string | null;
  totpLastCounter: number | null;
  profile: StaffProfile;
  createdAt: number;
}

interface StaffDb {
  id: string;
  email: string;
  role: StaffRow["role"];
  status: StaffRow["status"];
  password_hash: string | null;
  totp_secret: string | null;
  totp_pending: string | null;
  totp_last_counter: number | null;
  profile: StaffProfile;
  created_at: number;
}

function staffFromDb(r: StaffDb): StaffRow {
  return {
    id: r.id,
    email: r.email,
    role: r.role,
    status: r.status,
    passwordHash: r.password_hash,
    totpSecret: r.totp_secret,
    totpPending: r.totp_pending,
    totpLastCounter: r.totp_last_counter,
    profile: r.profile,
    createdAt: r.created_at,
  };
}

export function toStaffUser(row: StaffRow): StaffUser {
  return {
    id: row.id,
    role: row.role,
    firstName: row.profile.firstName,
    lastName: row.profile.lastName,
    displayName: row.profile.displayName,
    email: row.email,
    school: row.profile.school,
    tone: row.profile.tone,
    twoFactorEnabled: row.totpSecret !== null,
    twoFactorRequired: row.profile.twoFactorRequired,
    notifications: row.profile.notifications,
  };
}

export async function findStaffByEmail(db: Queryable, email: string): Promise<StaffRow | undefined> {
  const res = await db.query<StaffDb>("SELECT * FROM staff_accounts WHERE email = $1", [email]);
  return res.rows[0] ? staffFromDb(res.rows[0]) : undefined;
}

export async function findStaff(db: Queryable, id: string, lock = false): Promise<StaffRow | undefined> {
  const res = await db.query<StaffDb>(`SELECT * FROM staff_accounts WHERE id = $1${lock ? " FOR UPDATE" : ""}`, [id]);
  return res.rows[0] ? staffFromDb(res.rows[0]) : undefined;
}

export async function listStaff(db: Queryable, ids: readonly string[]): Promise<StaffRow[]> {
  const res = await db.query<StaffDb>("SELECT * FROM staff_accounts WHERE id = ANY($1::text[])", [ids]);
  return res.rows.map(staffFromDb);
}

export async function listTeachers(db: Queryable): Promise<StaffRow[]> {
  const res = await db.query<StaffDb>("SELECT * FROM staff_accounts WHERE role = 'teacher' AND status <> 'deleted' ORDER BY created_at, id");
  return res.rows.map(staffFromDb);
}

export async function saveStaff(db: Queryable, row: StaffRow): Promise<void> {
  await db.query(
    `INSERT INTO staff_accounts (id, email, role, status, password_hash, totp_secret, totp_pending, totp_last_counter, profile, created_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
     ON CONFLICT (id) DO UPDATE SET email = EXCLUDED.email, role = EXCLUDED.role, status = EXCLUDED.status,
       password_hash = EXCLUDED.password_hash, totp_secret = EXCLUDED.totp_secret, totp_pending = EXCLUDED.totp_pending,
       totp_last_counter = EXCLUDED.totp_last_counter, profile = EXCLUDED.profile`,
    [row.id, row.email, row.role, row.status, row.passwordHash, row.totpSecret, row.totpPending, row.totpLastCounter, JSON.stringify(row.profile), row.createdAt],
  );
}

/* ---------- Comptes élèves ---------- */

export interface StudentProfile {
  firstName: string;
  age: number;
  tone: Tone;
  avatar: Profile["avatar"];
  instrument: Instrument;
  level: Level;
  interests: string[];
  naming: Profile["naming"];
  parentValidated: boolean;
  registeredAt: number;
  device: string | null;
}

export interface StudentRow {
  id: string;
  code: string;
  secretHash: string;
  parentEmail: string | null;
  profile: StudentProfile;
  createdAt: number;
}

interface StudentDb {
  id: string;
  code: string;
  secret_hash: string;
  parent_email: string | null;
  profile: StudentProfile;
  created_at: number;
}

function studentFromDb(r: StudentDb): StudentRow {
  return { id: r.id, code: r.code, secretHash: r.secret_hash, parentEmail: r.parent_email, profile: r.profile, createdAt: r.created_at };
}

export async function findStudentByCode(db: Queryable, code: string): Promise<StudentRow | undefined> {
  const res = await db.query<StudentDb>("SELECT * FROM student_accounts WHERE code = $1", [code]);
  return res.rows[0] ? studentFromDb(res.rows[0]) : undefined;
}

export async function findStudent(db: Queryable, id: string, lock = false): Promise<StudentRow | undefined> {
  const res = await db.query<StudentDb>(`SELECT * FROM student_accounts WHERE id = $1${lock ? " FOR UPDATE" : ""}`, [id]);
  return res.rows[0] ? studentFromDb(res.rows[0]) : undefined;
}

export async function listStudents(db: Queryable, ids: readonly string[]): Promise<StudentRow[]> {
  const res = await db.query<StudentDb>("SELECT * FROM student_accounts WHERE id = ANY($1::text[])", [ids]);
  return res.rows.map(studentFromDb);
}

export async function saveStudent(db: Queryable, row: StudentRow): Promise<void> {
  await db.query(
    `INSERT INTO student_accounts (id, code, secret_hash, parent_email, profile, created_at) VALUES ($1, $2, $3, $4, $5, $6)
     ON CONFLICT (id) DO UPDATE SET secret_hash = EXCLUDED.secret_hash, parent_email = EXCLUDED.parent_email, profile = EXCLUDED.profile`,
    [row.id, row.code, row.secretHash, row.parentEmail, JSON.stringify(row.profile), row.createdAt],
  );
}

const STUDENT_INSTRUMENTS = new Set(["violin", "piano", "guitar", "clarinet", "recorder", "percussion", "none"]);

/** Profil vu par l'application élève (énumérations propres à la PWA). */
export function toProfile(row: StudentRow): Profile {
  const p = row.profile;
  return {
    id: row.id,
    code: row.code,
    firstName: p.firstName,
    avatar: p.avatar,
    age: Math.min(18, Math.max(5, p.age)),
    instrument: (STUDENT_INSTRUMENTS.has(p.instrument) ? p.instrument : "none") as Profile["instrument"],
    level: p.level === "cycle2" ? "cycle1" : p.level,
    interests: p.interests,
    naming: p.naming,
    accountStatus: p.parentValidated ? "active" : "pending_parent",
  };
}
