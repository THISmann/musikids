import { createSeedState } from "@musikids/demo-data/staff/index";
import { ADMIN_ID, SECOND_ADMIN_ID } from "@musikids/demo-data/staff/admin";
import { hashSeed } from "@musikids/demo-data/staff/teaching";
import { TEACHER_ID } from "@musikids/demo-data/staff/people";
import { AVATARS, SECRET_IMAGES, type Avatar } from "@musikids/contracts/student/contracts";
import { createRng, shuffle } from "@musikids/music-core/music/random";
import { generateTotpSecret } from "@musikids/security/totp";
import { tx, type Pool } from "@musikids/service-kit/db";
import { hashSecret } from "@musikids/service-kit/password";
import type { SecretBox } from "./crypto";
import { studentSecretMaterial } from "./crypto";
import { saveStaff, saveStudent, type StaffProfile, type StaffRow } from "./repo";

/** Comptes de démonstration (mêmes identifiants que le serveur simulé des applications). */
export const DEMO_STAFF = [
  { id: TEACHER_ID, email: "p.martin@tilleuls-musique.fr", password: "Solfege-2026!", role: "teacher", firstName: "Pierre", lastName: "Martin", displayName: "M. Martin", school: "École de musique des Tilleuls", tone: "sand" },
  { id: ADMIN_ID, email: "c.dubois@musikids.fr", password: "Partition-2026!", role: "admin", firstName: "Claire", lastName: "Dubois", displayName: "Claire Dubois", school: "MusiKids · équipe pédagogique", tone: "lilac" },
  { id: SECOND_ADMIN_ID, email: "k.benali@musikids.fr", password: "Partition-2026!", role: "admin", firstName: "Karim", lastName: "Benali", displayName: "Karim Benali", school: "MusiKids · équipe pédagogique", tone: "mint" },
] as const;

/** Léa : même secret que la démo de la PWA (soleil, poisson, étoile). */
export const DEMO_STUDENT = { code: "LEA-4821", images: ["sun", "fish", "star"] as const };

const NOTIFICATIONS = { newSubmission: true, weeklyDigest: true, inactiveStudents: true };

export function parseDemoTotp(value: string): Map<string, string> {
  return new Map(
    value
      .split(",")
      .map((pair) => pair.trim().split(":"))
      .filter((p): p is [string, string] => p.length === 2 && /^[A-Z2-7]{16,64}$/.test(p[1] ?? ""))
      .map(([email, secret]) => [email.toLowerCase(), secret]),
  );
}

/** Données de démonstration au premier démarrage (base vide, `SEED_DEMO=true`). */
export async function seedDemo(pool: Pool, box: SecretBox, demoTotp: Map<string, string>, now = Date.now()): Promise<boolean> {
  const { rows } = await pool.query<{ n: number }>("SELECT count(*)::int AS n FROM staff_accounts");
  if ((rows[0]?.n ?? 0) > 0) return false;
  const state = createSeedState(now);

  const staff: StaffRow[] = [];
  for (const t of state.teachers) {
    const demo = DEMO_STAFF.find((d) => d.id === t.id);
    const [firstName = t.name, ...rest] = t.name.split(" ");
    const profile: StaffProfile = {
      firstName,
      lastName: rest.join(" "),
      displayName: demo?.displayName ?? t.name,
      school: t.school,
      tone: t.tone,
      notifications: NOTIFICATIONS,
      twoFactorRequired: false,
      name: t.name,
      lastLogin: t.lastLogin,
      seedClasses: t.classes,
      seedStudents: t.students,
    };
    staff.push({
      id: t.id,
      email: t.email,
      role: "teacher",
      status: t.status,
      passwordHash: demo ? await hashSecret(demo.password) : null,
      totpSecret: null,
      totpPending: null,
      totpLastCounter: null,
      profile,
      createdAt: now,
    });
  }
  for (const d of DEMO_STAFF.filter((x) => x.role === "admin")) {
    staff.push({
      id: d.id,
      email: d.email,
      role: "admin",
      status: "active",
      passwordHash: await hashSecret(d.password),
      totpSecret: box.seal(demoTotp.get(d.email) ?? generateTotpSecret()),
      totpPending: null,
      totpLastCounter: null,
      profile: {
        firstName: d.firstName,
        lastName: d.lastName,
        displayName: d.displayName,
        school: d.school,
        tone: d.tone,
        notifications: NOTIFICATIONS,
        twoFactorRequired: true,
        name: `${d.firstName} ${d.lastName}`,
        lastLogin: null,
        seedClasses: 0,
        seedStudents: 0,
      },
      createdAt: now,
    });
  }

  const students = await Promise.all(
    state.students.map(async (s) => {
      const rng = createRng(hashSeed(s.code));
      const images = s.code === DEMO_STUDENT.code ? [...DEMO_STUDENT.images] : shuffle(rng, [...SECRET_IMAGES]).slice(0, 3);
      const avatar: Avatar = s.code === DEMO_STUDENT.code ? "leaf" : (AVATARS[hashSeed(s.id) % AVATARS.length] ?? "star");
      return {
        id: s.id,
        code: s.code,
        secretHash: await hashSecret(studentSecretMaterial(s.code, images)),
        parentEmail: null,
        profile: {
          firstName: s.firstName,
          age: s.age,
          tone: s.tone,
          avatar,
          instrument: s.instrument,
          level: s.level,
          interests: s.code === DEMO_STUDENT.code ? ["Chansons", "Rythme", "Jeux d'écoute", "Musiques de films", "Lire les notes"] : [],
          naming: "latin" as const,
          parentValidated: s.parentValidated,
          registeredAt: s.registeredAt,
          device: s.device,
        },
        createdAt: s.registeredAt,
      };
    }),
  );

  await tx(pool, async (client) => {
    for (const row of staff) await saveStaff(client, row);
    for (const row of students) await saveStudent(client, row);
  });
  return true;
}

/**
 * Comptes de test locaux, créés s'ils manquent (même sur une base déjà remplie) :
 * - enseignant `teacher@musikids.fr` / `teacher` (l'écran de connexion exige une adresse e-mail) ;
 * - élève `STU-0001` + soleil, lune, étoile (l'application élève se connecte par code et images).
 */
export const TEST_TEACHER = { id: "t-test-teacher", email: "teacher@musikids.fr", password: "teacher" } as const;
export const TEST_STUDENT = { id: "s-stu-0001", code: "STU-0001", images: ["sun", "moon", "star"] as const } as const;

export async function seedTestAccounts(pool: Pool, now = Date.now()): Promise<void> {
  const staff = await pool.query("SELECT 1 FROM staff_accounts WHERE email = $1", [TEST_TEACHER.email]);
  if (staff.rowCount === 0) {
    await saveStaff(pool, {
      id: TEST_TEACHER.id,
      email: TEST_TEACHER.email,
      role: "teacher",
      status: "active",
      passwordHash: await hashSecret(TEST_TEACHER.password),
      totpSecret: null,
      totpPending: null,
      totpLastCounter: null,
      profile: {
        firstName: "Teacher",
        lastName: "Test",
        displayName: "Teacher",
        school: "MusiKids · compte de test",
        tone: "mint",
        notifications: NOTIFICATIONS,
        twoFactorRequired: false,
        name: "Teacher Test",
        lastLogin: null,
        seedClasses: 0,
        seedStudents: 0,
      },
      createdAt: now,
    });
  }
  const student = await pool.query("SELECT 1 FROM student_accounts WHERE code = $1", [TEST_STUDENT.code]);
  if (student.rowCount === 0) {
    await saveStudent(pool, {
      id: TEST_STUDENT.id,
      code: TEST_STUDENT.code,
      secretHash: await hashSecret(studentSecretMaterial(TEST_STUDENT.code, [...TEST_STUDENT.images])),
      parentEmail: null,
      profile: {
        firstName: "Student",
        age: 9,
        tone: "mint",
        avatar: "star",
        instrument: "piano",
        level: "initiation",
        interests: [],
        naming: "latin",
        parentValidated: true,
        registeredAt: now,
        device: null,
      },
      createdAt: now,
    });
  }
}
