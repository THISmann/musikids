import { createRng, pick, randomInt, shuffle, type Rng } from "@musikids/music-core/music/random";
import type { ChatLog } from "@musikids/contracts/staff/classes";
import type { Instrument, Level, Tone } from "@musikids/contracts/staff/common";
import type { ClassRow, SecretImage, StudentRow } from "./state";

export const TEACHER_ID = "u-martin";
export const DAY = 86_400_000;

const TONES: Tone[] = ["mint", "peach", "pink", "sand", "lilac"];
const IMAGES: SecretImage[] = ["sun", "moon", "star", "heart", "cloud", "fish", "leaf", "music", "gift", "flame", "crown", "bell"];
const DEVICES = ["iPhone", "Android", "iPad", "Tablette Android", null] as const;

/** Lettres du prénom sans accents, comme dans les codes élèves de la PWA. */
function codeLetters(firstName: string): string {
  return firstName.normalize("NFD").replace(/[^A-Za-z]/g, "").toUpperCase().padEnd(3, "X").slice(0, 3);
}

interface StudentSpec {
  name: string;
  age: number;
  code?: string;
  step: number;
  days: number;
  done: number;
  device: string | null;
  skill?: number;
}

function makeStudent(rng: Rng, spec: StudentSpec, base: { instrument: Instrument; level: Level; total: number }, now: number): StudentRow {
  const skill = spec.skill ?? randomInt(rng, 55, 92);
  const axis = () => Math.max(20, Math.min(100, skill + randomInt(rng, -22, 14)));
  const code = spec.code ?? `${codeLetters(spec.name)}-${String(randomInt(rng, 1000, 9999))}`;
  return {
    id: `s-${code.toLowerCase()}`,
    code,
    firstName: spec.name,
    age: spec.age,
    tone: pick(rng, TONES),
    instrument: base.instrument,
    level: base.level,
    step: spec.step,
    lastActivityAt: now - spec.days * DAY - randomInt(rng, 1, 8) * 3_600_000,
    homeworkDone: spec.done,
    homeworkTotal: base.total,
    device: spec.device,
    registeredAt: now - randomInt(rng, 5, 40) * DAY,
    parentValidated: true,
    secretImages: shuffle(rng, IMAGES).slice(0, 3),
    skills: [axis(), axis(), axis(), axis(), axis(), axis()],
    weekMinutes: spec.days > 6 ? 0 : randomInt(rng, 12, 70),
    weekDays: spec.days > 6 ? 0 : randomInt(rng, 1, 6),
  };
}

/** Initiation 1 : les élèves des maquettes 7.4, 7.6 et 8.4. */
const INITIATION_1: StudentSpec[] = [
  { name: "Léa", age: 8, code: "LEA-4821", step: 7, days: 0, done: 6, device: "iPhone", skill: 88 },
  { name: "Noah", age: 9, code: "NOA-3157", step: 8, days: 1, done: 5, device: "Tablette Android", skill: 72 },
  { name: "Inès", age: 8, code: "INE-9024", step: 7, days: 0, done: 6, device: "iPhone", skill: 84 },
  { name: "Adam", age: 10, code: "ADA-6610", step: 9, days: 2, done: 4, device: "Android", skill: 80 },
  { name: "Jade", age: 9, code: "JAD-2283", step: 6, days: 9, done: 2, device: "iPad", skill: 62 },
  { name: "Malo", age: 8, code: "MAL-7745", step: 6, days: 3, done: 5, device: "Android", skill: 70 },
  { name: "Sacha", age: 9, code: "SAC-1408", step: 8, days: 0, done: 6, device: "iPhone", skill: 86 },
  { name: "Rose", age: 7, code: "ROS-5532", step: 5, days: 11, done: 1, device: null, skill: 48 },
  { name: "Tom", age: 9, code: "TOM-2716", step: 9, days: 1, done: 6, device: "Android", skill: 82 },
  { name: "Mila", age: 8, code: "MIL-6093", step: 8, days: 0, done: 6, device: "iPad", skill: 78 },
  { name: "Hugo", age: 9, code: "HUG-3380", step: 7, days: 2, done: 5, device: "iPhone", skill: 74 },
  { name: "Lina", age: 10, code: "LIN-8841", step: 10, days: 0, done: 6, device: "iPhone", skill: 92 },
  { name: "Yanis", age: 9, code: "YAN-1925", step: 8, days: 7, done: 4, device: "Android", skill: 66 },
  { name: "Zoé", age: 8, code: "ZOE-5507", step: 7, days: 1, done: 6, device: "iPad", skill: 81 },
  { name: "Nina", age: 8, code: "NIN-4462", step: 8, days: 0, done: 6, device: "Tablette Android", skill: 85 },
  { name: "Eva", age: 9, code: "EVA-7319", step: 7, days: 8, done: 5, device: "iPhone", skill: 69 },
  { name: "Alice", age: 8, code: "ALI-2054", step: 7, days: 1, done: 6, device: "Android", skill: 77 },
  { name: "Théo", age: 9, code: "THE-6188", step: 7, days: 3, done: 5, device: "iPhone", skill: 73 },
];

const OTHER_NAMES = [
  "Louise", "Gabriel", "Jules", "Lucas", "Manon", "Arthur", "Adèle", "Raphaël", "Ambre",
  "Liam", "Anna", "Nathan", "Léon", "Iris", "Romy", "Sohan", "Clara", "Victor", "Elena", "Timéo", "Agathe",
  "Mathis", "Juliette", "Basile", "Margaux", "Côme", "Lisa", "Robin", "Alba", "Naël", "Jeanne", "Oscar", "Capucine", "Milo",
];

function generated(rng: Rng, names: string[], ages: [number, number], steps: [number, number]): StudentSpec[] {
  return names.map((name) => {
    const days = rng() < 0.12 ? randomInt(rng, 7, 14) : randomInt(rng, 0, 4);
    return {
      name,
      age: randomInt(rng, ages[0], ages[1]),
      step: randomInt(rng, steps[0], steps[1]),
      days,
      done: days > 6 ? randomInt(rng, 1, 3) : randomInt(rng, 3, 6),
      device: pick(rng, DEVICES),
    };
  });
}

export function seedPeople(now: number): { classes: ClassRow[]; students: StudentRow[]; chatLogs: Record<string, ChatLog> } {
  const rng = createRng(20262027);
  const others = shuffle(rng, OTHER_NAMES);

  const init1 = INITIATION_1.map((s) => makeStudent(rng, s, { instrument: "piano", level: "initiation", total: 6 }, now));
  const init2 = generated(rng, others.slice(0, 15), [8, 10], [3, 8]).map((s) =>
    makeStudent(rng, s, { instrument: "recorder", level: "initiation", total: 6 }, now),
  );
  const cycle1 = generated(rng, ["Ethan", "Chloé", "Maël", ...others.slice(15, 24)], [10, 12], [4, 11]).map((s) => makeStudent(rng, s, { instrument: "violin", level: "cycle1", total: 5 }, now));
  const eveil = generated(rng, others.slice(24, 34), [6, 6], [2, 6]).map((s) =>
    makeStudent(rng, s, { instrument: "percussion", level: "eveil", total: 4 }, now),
  );

  /** Élèves inscrits mais dans aucune classe : pour tester l'ajout par code (7.5). */
  const free: StudentRow[] = [
    makeStudent(rng, { name: "Lou", age: 8, code: "LOU-2468", step: 3, days: 1, done: 0, device: "iPad" }, { instrument: "piano", level: "initiation", total: 0 }, now),
    { ...makeStudent(rng, { name: "Paul", age: 9, code: "PAU-1357", step: 1, days: 0, done: 0, device: "Android" }, { instrument: "guitar", level: "initiation", total: 0 }, now), parentValidated: false },
  ];

  const byName = new Map(init1.map((s) => [s.firstName, s.id]));
  const ids = (...names: string[]) => names.map((n) => byName.get(n) ?? "");
  const cycleIds = cycle1.map((s) => s.id);

  const classes: ClassRow[] = [
    {
      id: "c-initiation-1",
      teacherId: TEACHER_ID,
      name: "Initiation 1",
      color: "teal",
      illustration: "piano",
      schedule: "Jeudi 17 h",
      year: "2026-2027",
      level: "initiation",
      instrument: "piano",
      coTeacher: null,
      ranking: false,
      chatMode: "reactions",
      roadmapId: "rm-solfege-init1",
      studentIds: init1.map((s) => s.id),
      teams: [
        { id: "t-croches", name: "Les Croches", color: "teal", memberIds: ids("Léa", "Noah", "Inès", "Alice"), captainId: byName.get("Léa") ?? null },
        { id: "t-blanches", name: "Les Blanches", color: "peach", memberIds: ids("Adam", "Jade", "Malo", "Rose"), captainId: byName.get("Jade") ?? null },
        { id: "t-soupirs", name: "Les Soupirs", color: "lilac", memberIds: ids("Sacha", "Tom", "Mila", "Hugo", "Théo"), captainId: byName.get("Mila") ?? null },
        { id: "t-rondes", name: "Les Rondes", color: "sand", memberIds: ids("Lina", "Yanis", "Zoé", "Nina", "Eva"), captainId: byName.get("Lina") ?? null },
      ],
      groups: [
        { id: "g-cle-de-fa", name: "Clé de fa à revoir", memberIds: ids("Jade", "Rose", "Malo", "Adam", "Noah"), severity: "err", origin: "Créé depuis les statistiques" },
        { id: "g-niveau-2", name: "Prêts pour le niveau 2", memberIds: ids("Léa", "Inès", "Sacha", "Tom", "Nina", "Zoé"), severity: "ok", origin: null },
      ],
      announcements: [
        { id: "an-1", text: "Pensez à apporter votre cahier de musique jeudi : nous commençons la clé de fa !", emailParents: false, createdAt: now - 6 * DAY },
      ],
      submissionRate: 86,
      averageScore: 78,
      weakTopic: { label: "Clé de fa", severity: "err" },
      topics: [
        { label: "Durées", score: 88 },
        { label: "Pulsation", score: 84 },
        { label: "Clapback", score: 79 },
        { label: "Lecture clé de sol", score: 76 },
        { label: "Intervalles quinte/quarte", score: 63 },
        { label: "Dictée", score: 58 },
        { label: "Lecture clé de fa", score: 47 },
      ],
    },
    {
      id: "c-initiation-2",
      teacherId: TEACHER_ID,
      name: "Initiation 2",
      color: "peach",
      illustration: "recorder",
      schedule: "Mercredi 14 h",
      year: "2026-2027",
      level: "initiation",
      instrument: "recorder",
      coTeacher: null,
      ranking: true,
      chatMode: "reactions",
      roadmapId: "rm-solfege-init2",
      studentIds: init2.map((s) => s.id),
      teams: [],
      groups: [],
      announcements: [],
      submissionRate: 72,
      averageScore: 71,
      weakTopic: { label: "Intervalles", severity: "warn" },
      topics: [
        { label: "Durées", score: 81 },
        { label: "Lecture clé de sol", score: 74 },
        { label: "Intervalles", score: 58 },
        { label: "Dictée", score: 61 },
      ],
    },
    {
      id: "c-cycle-1-2",
      teacherId: TEACHER_ID,
      name: "Cycle 1 · 2ᵉ année",
      color: "lilac",
      illustration: "violin",
      schedule: "Mardi 18 h",
      year: "2026-2027",
      level: "cycle1",
      instrument: "violin",
      coTeacher: "Mme Leroy",
      ranking: true,
      chatMode: "text",
      roadmapId: "rm-solfege-c1-2",
      studentIds: cycleIds,
      teams: [
        { id: "t-doubles-croches", name: "Les Doubles croches", color: "teal", memberIds: cycleIds.slice(0, 3), captainId: cycleIds[0] ?? null },
        { id: "t-triolets", name: "Les Triolets", color: "peach", memberIds: cycleIds.slice(3, 6), captainId: cycleIds[3] ?? null },
        { id: "t-syncopes", name: "Les Syncopes", color: "lilac", memberIds: cycleIds.slice(6, 9), captainId: cycleIds[6] ?? null },
        { id: "t-points", name: "Les Points d'orgue", color: "sand", memberIds: cycleIds.slice(9, 12), captainId: cycleIds[9] ?? null },
      ],
      groups: [],
      announcements: [],
      submissionRate: 91,
      averageScore: 83,
      weakTopic: { label: "Dictée", severity: "warn" },
      topics: [
        { label: "Rythme", score: 89 },
        { label: "Intervalles", score: 80 },
        { label: "Dictée", score: 64 },
        { label: "Accords", score: 77 },
      ],
    },
    {
      id: "c-eveil-6",
      teacherId: TEACHER_ID,
      name: "Éveil 6 ans",
      color: "sand",
      illustration: "conga",
      schedule: "Samedi 10 h",
      year: "2026-2027",
      level: "eveil",
      instrument: "percussion",
      coTeacher: null,
      ranking: false,
      chatMode: "reactions",
      roadmapId: "rm-eveil",
      studentIds: eveil.map((s) => s.id),
      teams: [],
      groups: [],
      announcements: [],
      submissionRate: 64,
      averageScore: 80,
      weakTopic: { label: "Pulsation", severity: "warn" },
      topics: [
        { label: "Aigu ou grave", score: 90 },
        { label: "Long ou court", score: 84 },
        { label: "Pulsation", score: 66 },
        { label: "Fort ou doux", score: 88 },
      ],
    },
  ];

  const minutes = (m: number) => now - m * 60_000;
  const chatLogs: Record<string, ChatLog> = {
    "c-initiation-1": [
      { at: minutes(60 * 49), team: "Les Croches", author: "Léa", text: "Bravo !", filtered: false },
      { at: minutes(60 * 49 - 1), team: "Les Croches", author: "Noah", text: "Réécoute !", filtered: false },
      { at: minutes(60 * 49 - 2), team: "Les Blanches", author: "Jade", text: "Je pense que c'est ça", filtered: false },
      { at: minutes(60 * 49 - 3), team: "Les Rondes", author: "Lina", text: "On vote ?", filtered: false },
      { at: minutes(60 * 49 - 4), team: "Les Soupirs", author: "Mila", text: "Bravo !", filtered: false },
    ],
    "c-cycle-1-2": [
      { at: minutes(30), team: "Les Doubles croches", author: "Ethan", text: "je pense que c'est la quinte", filtered: false },
      { at: minutes(29), team: "Les Doubles croches", author: "Chloé", text: "non réécoute c'est plus petit", filtered: false },
      { at: minutes(28), team: "Les Doubles croches", author: "Ethan", text: "████", filtered: true },
    ],
  };

  return { classes, students: [...init1, ...init2, ...cycle1, ...eveil, ...free], chatLogs };
}
