import type {
  Activity,
  Canon,
  Collection,
  CollectionEntry,
  Course,
  GlobalStats,
  Instrument,
  JournalEntry,
  ModuleKey,
  Question,
  QuestionBank,
  Report,
  Roadmap,
  RoadmapStepEdit,
  TeacherAccount,
} from "@musikids/contracts/staff/admin";
import type { Tone } from "@musikids/contracts/staff/common";
import { DAY, TEACHER_ID } from "./people";

export const ADMIN_ID = "u-dubois";
export const SECOND_ADMIN_ID = "u-benali";
const TONES: Tone[] = ["mint", "peach", "lilac", "pink", "sand"];

const INIT1_STEPS: [title: string, activities: number, bank: number, state: RoadmapStepEdit["state"], active: number][] = [
  ["Le son et le silence", 4, 20, "published", 0],
  ["Aigu et grave", 4, 20, "published", 0],
  ["La portée", 5, 22, "published", 0],
  ["Les notes Do Ré Mi", 5, 22, "published", 0],
  ["La pulsation", 4, 22, "published", 1],
  ["Noire et silence", 5, 24, "published", 0],
  ["La blanche et la ronde", 5, 24, "modified", 4],
  ["La clé de fa", 6, 26, "published", 1],
  ["Les intervalles : la quinte", 5, 21, "published", 0],
  ["Les croches", 5, 20, "published", 0],
  ["Les nuances", 3, 14, "new", 0],
  ["Ma première mélodie", 5, 22, "published", 0],
];

const GENERIC_STEPS = [
  "Premiers sons", "Le rythme du cœur", "La portée", "Do, Ré, Mi", "Fa, Sol", "La et Si", "Noire et blanche", "La ronde",
  "Les silences", "Les croches", "Monter et descendre", "La clé de fa", "Les intervalles", "Les nuances", "Les reprises",
  "Les accords", "La gamme de Do", "Ma première pièce",
];

function steps(prefix: string, count: number, detailed?: typeof INIT1_STEPS): RoadmapStepEdit[] {
  return Array.from({ length: count }, (_, i) => {
    const d = detailed?.[i];
    return {
      id: `${prefix}-${String(i + 1)}`,
      title: d?.[0] ?? GENERIC_STEPS[i % GENERIC_STEPS.length] ?? `Étape ${String(i + 1)}`,
      tone: TONES[i % TONES.length] ?? "mint",
      activities: d?.[1] ?? 4 + (i % 3),
      bankSize: d?.[2] ?? 20 + (i % 5),
      recommended: 3,
      state: d?.[3] ?? "published",
      activeHomework: d?.[4] ?? 0,
      courseId: `course-${prefix}-${String(i + 1)}`,
      bankId: `bank-${prefix}-${String(i + 1)}`,
    };
  });
}

interface RoadmapSpec {
  id: string;
  prefix: string;
  module: ModuleKey;
  name: string;
  subtitle: string;
  count: number;
  version: number | null;
  draft: number | null;
  status: Roadmap["status"];
  students: number | null;
  pass: number;
  guest: boolean;
  by: string;
  daysAgo: number;
}

const ROADMAPS: RoadmapSpec[] = [
  { id: "rm-eveil", prefix: "eveil", module: "solfege", name: "Éveil", subtitle: "5-7 ans", count: 10, version: 2, draft: null, status: "published", students: 214, pass: 7, guest: true, by: "Claire D.", daysAgo: 25 },
  { id: "rm-solfege-init1", prefix: "init1", module: "solfege", name: "Initiation 1", subtitle: "7-9 ans · découverte libre", count: 12, version: 4, draft: 5, status: "published", students: 312, pass: 7, guest: true, by: "Claire D.", daysAgo: 0 },
  { id: "rm-solfege-init2", prefix: "init2", module: "solfege", name: "Initiation 2", subtitle: "8-10 ans", count: 12, version: 3, draft: null, status: "published", students: 188, pass: 7, guest: false, by: "Karim B.", daysAgo: 9 },
  { id: "rm-solfege-c1-1", prefix: "c11", module: "solfege", name: "Cycle 1 · 1ʳᵉ année", subtitle: "9-12 ans", count: 14, version: 1, draft: null, status: "published", students: 96, pass: 8, guest: false, by: "Claire D.", daysAgo: 40 },
  { id: "rm-solfege-c1-2", prefix: "c12", module: "solfege", name: "Cycle 1 · 2ᵉ année", subtitle: "10-13 ans", count: 14, version: null, draft: 1, status: "draft", students: null, pass: 8, guest: false, by: "Claire D.", daysAgo: 3 },
  { id: "rm-programme-2025", prefix: "p2025", module: "solfege", name: "Solfège · programme 2025", subtitle: "Ancien programme", count: 18, version: 6, draft: null, status: "archived", students: null, pass: 7, guest: false, by: "Karim B.", daysAgo: 160 },
  { id: "rm-piano-1", prefix: "piano1", module: "piano", name: "Piano · débutant", subtitle: "6-10 ans", count: 10, version: 2, draft: null, status: "published", students: 143, pass: 7, guest: true, by: "Karim B.", daysAgo: 30 },
  { id: "rm-piano-2", prefix: "piano2", module: "piano", name: "Piano · niveau 2", subtitle: "8-12 ans", count: 10, version: 1, draft: null, status: "published", students: 58, pass: 7, guest: false, by: "Karim B.", daysAgo: 50 },
  { id: "rm-piano-dechiffrage", prefix: "pianod", module: "piano", name: "Piano · déchiffrage", subtitle: "9-14 ans", count: 8, version: null, draft: 1, status: "draft", students: null, pass: 7, guest: false, by: "Claire D.", daysAgo: 6 },
  { id: "rm-guitare-1", prefix: "gtr1", module: "guitare", name: "Guitare · premiers accords", subtitle: "8-12 ans", count: 9, version: 2, draft: null, status: "published", students: 77, pass: 7, guest: true, by: "Karim B.", daysAgo: 21 },
  { id: "rm-guitare-tab", prefix: "gtr2", module: "guitare", name: "Guitare · tablature", subtitle: "9-14 ans", count: 8, version: 1, draft: null, status: "published", students: 31, pass: 7, guest: false, by: "Karim B.", daysAgo: 70 },
  { id: "rm-clarinette-1", prefix: "cla1", module: "clarinette", name: "Clarinette · débutant", subtitle: "8-12 ans", count: 10, version: 1, draft: null, status: "published", students: 42, pass: 7, guest: false, by: "Claire D.", daysAgo: 45 },
  { id: "rm-clarinette-2", prefix: "cla2", module: "clarinette", name: "Clarinette · niveau 2", subtitle: "9-13 ans", count: 10, version: null, draft: 1, status: "draft", students: null, pass: 7, guest: false, by: "Claire D.", daysAgo: 12 },
  { id: "rm-violon-1", prefix: "vln1", module: "violon", name: "Violon · premières notes", subtitle: "6-10 ans", count: 10, version: 1, draft: null, status: "published", students: 64, pass: 7, guest: true, by: "Karim B.", daysAgo: 33 },
  { id: "rm-flute-1", prefix: "flt1", module: "flute", name: "Flûte à bec · débutant", subtitle: "6-10 ans", count: 9, version: 1, draft: null, status: "published", students: 88, pass: 7, guest: true, by: "Claire D.", daysAgo: 60 },
];

function seedRoadmaps(now: number): Roadmap[] {
  return ROADMAPS.map((r) => ({
    id: r.id,
    module: r.module,
    name: r.name,
    subtitle: r.subtitle,
    steps: r.count,
    version: r.version,
    draftVersion: r.draft,
    status: r.status,
    activeStudents: r.students,
    passScore: r.pass,
    quizLength: 10,
    guestAccess: r.guest,
    updatedBy: r.by,
    updatedAt: now - r.daysAgo * DAY - 2 * 3_600_000,
    stepsList: steps(r.prefix, r.count, r.prefix === "init1" ? INIT1_STEPS : undefined),
    changes:
      r.prefix === "init1"
        ? [
            { kind: "modified", label: "Étape 7 « La blanche et la ronde » : cours réécrit (activité Théorie)" },
            { kind: "modified", label: "Étape 7 : 4 questions ajoutées à la banque (24 au total)" },
            { kind: "new", label: "Étape 11 « Les nuances » ajoutée" },
          ]
        : [],
    teachersUsing: r.students ? Math.max(2, Math.round(r.students / 14)) : 0,
    publishedAt: r.version ? now - (r.daysAgo + 20) * DAY : null,
  }));
}

/** Contenu par défaut d'une activité générée. */
export function defaultActivities(title: string, count: number): Activity[] {
  const kinds: Activity["kind"][] = ["listen", "theory", "example", "song", "video"];
  const labels: Record<Activity["kind"], string> = { listen: "Écoute", theory: "Théorie", example: "Exemple", song: "Chanson", video: "Vidéo" };
  return Array.from({ length: Math.min(count, 5) }, (_, i) => {
    const kind = kinds[i] ?? "example";
    return {
      id: `a${String(i + 1)}`,
      kind,
      title: labels[kind],
      subtitle: i === 0 ? "Le son avant le signe" : title,
      blocks: [
        { type: "heading", text: i === 1 ? title : `${labels[kind]} · ${title}` },
        { type: "paragraph", text: "Contenu à rédiger. Commencez par faire écouter : l'élève découvre le son avant le signe." },
      ],
    };
  });
}

function seedCourse(now: number): Course {
  return {
    id: "course-init1-7",
    roadmapId: "rm-solfege-init1",
    roadmapName: "Solfège · Initiation 1",
    step: 7,
    title: "La blanche et la ronde",
    savedAt: now - 60_000,
    activities: [
      {
        id: "a1",
        kind: "listen",
        title: "Écoute",
        subtitle: "Deux sons qui durent",
        blocks: [
          { type: "heading", text: "Écoute bien" },
          { type: "paragraph", text: "Écoute ces deux sons. Lequel dure le plus longtemps ? Frappe dans tes mains à chaque temps pour compter." },
          { type: "score", abc: "X:1\nM:4/4\nL:1/4\nK:C\n|C2 C2|C4|", tempo: 72 },
        ],
      },
      {
        id: "a2",
        kind: "theory",
        title: "Théorie",
        subtitle: "La blanche et la ronde",
        blocks: [
          { type: "heading", text: "Deux notes qui durent longtemps" },
          {
            type: "paragraph",
            text: "La blanche dure 2 temps : on compte « 1, 2 ». La ronde dure 4 temps : « 1, 2, 3, 4 ». La blanche a une tige, la ronde n'en a pas. Une ronde vaut donc deux blanches.",
          },
          { type: "score", abc: "X:1\nM:4/4\nL:1/4\nK:C\n|G2 G2|E4|", tempo: 72 },
          { type: "voice", label: "Voix off · Claire", file: "theorie-etape-7.mp3", seconds: 34 },
        ],
      },
      {
        id: "a3",
        kind: "example",
        title: "Exemple",
        subtitle: "Compter en frappant",
        blocks: [
          { type: "heading", text: "À toi de compter" },
          { type: "paragraph", text: "Frappe la pulsation et dis « blanche » sur deux temps, « ron-de » sur quatre temps." },
          { type: "score", abc: "X:1\nM:4/4\nL:1/4\nK:C\n|E2 D2|C4|E2 E2|D4|", tempo: 72 },
        ],
      },
      {
        id: "a4",
        kind: "song",
        title: "Chanson",
        subtitle: "Au clair de la lune",
        blocks: [
          { type: "heading", text: "Au clair de la lune" },
          { type: "paragraph", text: "Repère les blanches et la ronde à la fin de chaque phrase." },
          { type: "score", abc: "X:1\nM:4/4\nL:1/4\nK:C\n|C C C D|E2 D2|C E D D|C4|", tempo: 80 },
        ],
      },
      {
        id: "a5",
        kind: "video",
        title: "Vidéo",
        subtitle: "Facultative · 1 min 20",
        blocks: [{ type: "paragraph", text: "Une pianiste montre la différence entre blanche et ronde sur le clavier." }],
      },
    ],
  };
}

const q = (id: string, partial: Omit<Question, "id" | "status" | "insight"> & { insight?: string }): Question => ({
  id,
  status: "published",
  insight: null,
  ...partial,
});

export function defaultQuestions(prefix: string, count: number, topic: string): Question[] {
  return Array.from({ length: count }, (_, i) =>
    q(`${prefix}q${String(i + 1)}`, {
      type: i % 3 === 0 ? "truefalse" : "mcq-text",
      prompt: i % 3 === 0 ? `Affirmation n° ${String(i + 1)} sur « ${topic} » : vrai ou faux ?` : `Question n° ${String(i + 1)} · ${topic}`,
      choices: i % 3 === 0 ? [{ label: "Vrai", figure: null }, { label: "Faux", figure: null }] : ["Réponse A", "Réponse B", "Réponse C"].map((label) => ({ label, figure: null })),
      correct: 0,
      explanation: "Explication affichée à l'élève après sa réponse.",
      topic,
      difficulty: 1 + (i % 3),
      successRate: 60 + ((i * 7) % 30),
    }),
  );
}

function seedBank(): QuestionBank {
  const durations = ["1 temps", "2 temps", "3 temps", "4 temps"].map((label) => ({ label, figure: null }));
  const detailed: Question[] = [
    q("q1", { type: "mcq-image", prompt: "Combien de temps dure une blanche ?", choices: durations, correct: 1, explanation: "La blanche dure 2 temps : on compte « 1, 2 ».", topic: "Durées", difficulty: 1, successRate: 86 }),
    q("q2", { type: "mcq-image", prompt: "Combien de temps dure une ronde ?", choices: durations, correct: 3, explanation: "La ronde dure 4 temps.", topic: "Durées", difficulty: 1, successRate: 79 }),
    q("q3", { type: "mcq-audio", prompt: "Écoute : est-ce une blanche ou une ronde ?", choices: [{ label: "Blanche", figure: "n-h" }, { label: "Ronde", figure: "n-w" }], correct: 1, explanation: "Le son dure 4 temps : c'est une ronde.", topic: "Écoute", difficulty: 1, successRate: 72 }),
    q("q4", {
      type: "mcq-image",
      prompt: "Quelle note dure 4 temps ?",
      choices: [{ label: "Noire", figure: "n-q" }, { label: "Blanche", figure: "n-h" }, { label: "Ronde", figure: "n-w" }, { label: "Croche", figure: "n-8" }],
      correct: 2,
      explanation: "La ronde n'a pas de tige : elle dure 4 temps, soit deux blanches.",
      topic: "Durées",
      difficulty: 2,
      successRate: 64,
      insight: "Souvent confondue avec la blanche (28 % des réponses). Pensez à revoir la tige en classe.",
    }),
    q("q5", { type: "truefalse", prompt: "Une blanche vaut deux noires.", choices: [{ label: "Vrai", figure: null }, { label: "Faux", figure: null }], correct: 0, explanation: "2 temps = 1 temps + 1 temps.", topic: "Durées", difficulty: 1, successRate: 70 }),
    q("q6", { type: "mcq-text", prompt: "Combien de blanches dans une ronde ?", choices: ["1", "2", "3", "4"].map((label) => ({ label, figure: null })), correct: 1, explanation: "4 temps ÷ 2 temps = 2 blanches.", topic: "Calcul", difficulty: 2, successRate: 68 }),
    q("q7", { type: "clapback", prompt: "Tape le rythme : blanche, blanche, ronde.", choices: [], correct: 0, explanation: "On frappe une fois par note et on tient le son.", topic: "Rythme", difficulty: 2, successRate: 74 }),
    q("q8", { type: "order", prompt: "Range du plus court au plus long.", choices: [{ label: "Noire", figure: "n-q" }, { label: "Blanche", figure: "n-h" }, { label: "Ronde", figure: "n-w" }], correct: 0, explanation: "Noire (1), blanche (2), ronde (4).", topic: "Durées", difficulty: 2, successRate: 81 }),
    q("q9", { type: "mcq-image", prompt: "Quelle note a une tige et une tête blanche ?", choices: [{ label: "Noire", figure: "n-q" }, { label: "Blanche", figure: "n-h" }, { label: "Ronde", figure: "n-w" }], correct: 1, explanation: "Tête blanche + tige = blanche.", topic: "Lecture", difficulty: 1, successRate: 66 }),
  ];
  return {
    id: "bank-init1-7",
    roadmapName: "Solfège · Initiation 1",
    step: 7,
    stepTitle: "La blanche et la ronde",
    passScore: 7,
    quizLength: 10,
    minimum: 20,
    questions: [...detailed, ...defaultQuestions("x", 15, "Durées")],
  };
}

function entry(id: string, e: Partial<CollectionEntry> & Pick<CollectionEntry, "reference">): CollectionEntry {
  return {
    id,
    unit: "Noire",
    meter: "4/4",
    hands: "one",
    enteredBy: null,
    enteredAt: null,
    verification: "todo",
    verifiedBy: null,
    published: false,
    lineId: null,
    ...e,
  };
}

function seedCollections(now: number): Collection[] {
  const yesterday = now - DAY;
  return [
    {
      id: "col-tableau",
      name: "Tableau métrorythmique",
      total: 230,
      entered: 182,
      verified: 134,
      pending: 48,
      published: 120,
      entries: [
        entry("tab-14-1", { reference: "Carte 14 · ligne 1", unit: "Noire", meter: "2/4", hands: "two", enteredBy: "Claire D.", enteredAt: yesterday, verification: "pending" }),
        entry("tab-14-2", { reference: "Carte 14 · ligne 2", unit: "Noire", meter: "2/4", hands: "two", enteredBy: "Claire D.", enteredAt: yesterday, verification: "pending" }),
        entry("tab-9-6", { reference: "Carte 9 · ligne 6", unit: "Croche", meter: "3/4", enteredBy: "Karim B.", enteredAt: now - 6 * DAY, verification: "verified", verifiedBy: "Claire D.", published: true }),
        entry("tab-4-9", { reference: "Carte 4 · ligne 9", enteredBy: "Claire D.", enteredAt: now - 12 * DAY, verification: "verified", verifiedBy: "Karim B.", published: true }),
        entry("tab-15-3", { reference: "Carte 15 · ligne 3", meter: "6/8", unit: "Croche" }),
        entry("tab-3-2", { reference: "Carte 3 · ligne 2", meter: "3/4", enteredBy: "Karim B.", enteredAt: now - 2 * DAY, verification: "pending", lineId: "3-2" }),
        entry("tab-2-1", { reference: "Carte 2 · ligne 1", meter: "2/4", enteredBy: "Karim B.", enteredAt: now - 30 * DAY, verification: "verified", verifiedBy: "Claire D.", lineId: "2-1" }),
        ...[1, 2, 3, 4, 5].map((n) =>
          entry(`tab-1-${String(n)}`, { reference: `Carte 1 · ligne ${String(n)}`, enteredBy: "Claire D.", enteredAt: now - 40 * DAY, verification: "verified", verifiedBy: "Karim B.", published: true, lineId: `1-${String(n)}` }),
        ),
      ],
    },
    {
      id: "col-canons",
      name: "Canons",
      total: 140,
      entered: 64,
      verified: 51,
      pending: 13,
      published: 48,
      entries: [
        entry("canon-42", { reference: "Canon n° 42 · trois voix", meter: "4/4", enteredBy: "Claire D.", enteredAt: now - 4 * DAY, verification: "pending" }),
        entry("canon-12", { reference: "Canon n° 12 · deux voix", meter: "4/4", enteredBy: "Karim B.", enteredAt: now - 50 * DAY, verification: "verified", verifiedBy: "Claire D.", published: true }),
        entry("canon-7", { reference: "Canon n° 7 · Frère Jacques", meter: "4/4", enteredBy: "Claire D.", enteredAt: now - 80 * DAY, verification: "verified", verifiedBy: "Karim B.", published: true }),
        entry("canon-43", { reference: "Canon n° 43 · quatre voix", meter: "3/4" }),
      ],
    },
  ];
}

function seedCanon(now: number): Canon {
  const pattern: Canon["measures"] = [["q", "q", "h"], ["8", "8", "q", "q"], ["q", "8", "q", "q"], ["w"]];
  return {
    id: "canon-42",
    title: "Canon n° 42 · trois voix",
    source: "Canons · n° 42 · p. 10",
    tempo: 80,
    meter: "4/4",
    key: "Fa majeur",
    metronome: true,
    measures: [...pattern, ...pattern, ...pattern].map((m) => [...m]),
    fermatas: [4, 8, 12],
    voices: [
      { name: "Voix 1", entry: 1 },
      { name: "Voix 2", entry: 5 },
      { name: "Voix 3", entry: 9 },
    ],
    studentVoice: 2,
    playedVoices: [1],
    timbre: "Piano",
    repeats: 2,
    enteredBy: "Claire Dubois",
    enteredById: ADMIN_ID,
    enteredAt: now - 4 * DAY,
    verification: "pending",
    reviewer: null,
  };
}

function seedTeachers(now: number): TeacherAccount[] {
  const t = (id: string, name: string, tone: Tone, classes: number, students: number, twoFactor: boolean, days: number | null, status: TeacherAccount["status"]): TeacherAccount => ({
    id,
    name,
    email: `${name.charAt(0).toLowerCase()}.${(name.split(" ")[1] ?? "").toLowerCase()}@tilleuls-musique.fr`,
    school: "École de musique des Tilleuls",
    tone,
    classes,
    students,
    twoFactor,
    lastLogin: days === null ? null : now - days * DAY,
    status,
  });
  return [
    t(TEACHER_ID, "Pierre Martin", "sand", 4, 55, false, 0, "active"),
    t("u-leroy", "Sophie Leroy", "pink", 2, 27, true, 1, "active"),
    t("u-moreau", "Julien Moreau", "mint", 3, 41, false, 3, "active"),
    t("u-diallo", "Amina Diallo", "lilac", 2, 22, true, 5, "active"),
    t("u-bernard", "Lucas Bernard", "peach", 0, 0, false, null, "invited"),
    t("u-petit", "Hélène Petit", "sand", 1, 9, false, 60, "suspended"),
  ];
}

function seedInstruments(): Instrument[] {
  const bank = (register: string, range: string, dynamics: string, sizeMb: number, offline = true, status: "published" | "processing" = "published") => ({ register, range, dynamics, sizeMb, offline, status });
  return [
    { id: "piano", name: "Piano", subtitle: "88 notes · 3 nuances", illustration: "piano", tone: "peach", transposition: "Ut : non transpositeur", transposedDisplay: false, range: "La0 → Do8", fingerings: null, banks: [bank("Grave", "La0 → Si2", "p · mf · f", 9.8), bank("Médium", "Do3 → Si5", "p · mf · f", 14.2), bank("Aigu", "Do6 → Do8", "p · mf · f", 6.1)], usage: "Utilisé par 6 feuilles de route et tous les ateliers d'écoute." },
    { id: "clarinette", name: "Clarinette Si♭", subtitle: "Transpositrice", illustration: "clarinet", tone: "sand", transposition: "Si♭ : écrit un ton au-dessus", transposedDisplay: true, range: "Mi3 → Do7", fingerings: "boehm.csv (42)", banks: [bank("Chalumeau", "Ré3 → Si♭3", "p · f", 4.2), bank("Clairon", "Si3 → Do5", "p · f", 5.1), bank("Aigu", "Do♯5 → Sol5", "f", 1.8, false, "processing")], usage: "Utilisé par 2 feuilles de route, l'atelier « Note sur l'instrument » et les cours de clarinette." },
    { id: "flute", name: "Flûte à bec", subtitle: "Doigtés baroques", illustration: "recorder", tone: "lilac", transposition: "Ut, sonne une octave au-dessus", transposedDisplay: false, range: "Do5 → Ré7", fingerings: "baroque.csv (28)", banks: [bank("Soprano", "Do5 → Ré7", "mf", 3.4)], usage: "Utilisé par 1 feuille de route et la classe Initiation 2." },
    { id: "violon", name: "Violon", subtitle: "Sol3 → Mi7", illustration: "violin", tone: "pink", transposition: "Ut : non transpositeur", transposedDisplay: false, range: "Sol3 → Mi7", fingerings: null, banks: [bank("Arco", "Sol3 → Mi7", "p · f", 8.7), bank("Pizzicato", "Sol3 → Mi6", "mf", 2.9)], usage: "Utilisé par 1 feuille de route." },
    { id: "guitare", name: "Guitare", subtitle: "Tablature", illustration: "guitar", tone: "mint", transposition: "Ut, sonne une octave en dessous", transposedDisplay: false, range: "Mi2 → Si5", fingerings: "tablature.csv (36)", banks: [bank("Cordes à vide et accords", "Mi2 → Si5", "mf", 6.4)], usage: "Utilisé par 2 feuilles de route." },
    { id: "percussions", name: "Percussions", subtitle: "Clapback, canons", illustration: "conga", tone: "sand", transposition: "Sans hauteur", transposedDisplay: false, range: "—", fingerings: null, banks: [bank("Mains et baguettes", "—", "p · f", 2.2)], usage: "Utilisé par le clapback, les canons et le tableau métrorythmique." },
    { id: "voix", name: "Voix « la-la »", subtitle: "Chant, singback", illustration: "mascot", tone: "mint", transposition: "Ut", transposedDisplay: false, range: "Do4 → Sol5", fingerings: null, banks: [bank("Voix d'enfant", "Do4 → Sol5", "mf", 3.9)], usage: "Utilisé par le singback et les chansons." },
  ];
}

function seedReports(now: number): Report[] {
  return [
    {
      id: "r-filtre",
      kind: "filtered",
      title: "Message filtré dans un salon d'équipe",
      context: "Cycle 1 · 2ᵉ année · Les Doubles croches · texte modéré",
      at: now - 20 * 60_000,
      status: "open",
      room: { name: "Les Doubles croches", context: "Quiz du mardi · question 7 · 3 élèves" },
      messages: [
        { author: "Ethan", tone: "peach", text: "je pense que c'est la quinte", flag: "none" },
        { author: "Chloé", tone: "mint", text: "non réécoute c'est plus petit", flag: "none" },
        { author: "Ethan", tone: "peach", text: "t'es vraiment ████ toi", flag: "masked" },
        { author: "Maël", tone: "lilac", text: "Réécoute !", flag: "preset" },
      ],
      roomMode: "text",
    },
    {
      id: "r-pseudo",
      kind: "nickname",
      title: "Pseudo signalé par un professeur",
      context: "Initiation 2 · signalé par Mme Diallo",
      at: now - DAY,
      status: "open",
      room: null,
      messages: [{ author: "Pseudo affiché", tone: "grey", text: "« Le roi des nuls »", flag: "none" }],
      roomMode: "reactions",
    },
    {
      id: "r-voix-adulte",
      kind: "recording",
      title: "Enregistrement : voix d'un adulte",
      context: "Devoir « Chanter Frère Jacques » · classé",
      at: now - 3 * DAY,
      status: "closed",
      room: null,
      messages: [],
      roomMode: "reactions",
    },
  ];
}

function seedJournal(now: number): JournalEntry[] {
  const j = (id: string, ago: number, author: "C" | "K", action: string, target: string): JournalEntry => ({
    id,
    at: now - ago,
    author: author === "C" ? "Claire Dubois" : "Karim Benali",
    tone: author === "C" ? "lilac" : "mint",
    action,
    target,
  });
  const min = 60_000;
  return [
    j("j7", 25 * min, "C", "Brouillon v5", "Solfège · Initiation 1, étape 7"),
    j("j6", 52 * min, "C", "Saisie", "Canon n° 42 (à vérifier)"),
    j("j5", DAY + 2 * 3_600_000, "K", "Vérifié", "Tableau, carte 9, ligne 6"),
    j("j4", DAY + 5 * 3_600_000, "K", "Publié v3", "Clé de fa · toute la portée"),
    j("j3", 5 * DAY, "C", "Enseignant suspendu", "Hélène Petit"),
    j("j2", 6 * DAY, "K", "Banque de sons", "Clarinette, registre aigu"),
    j("j1", 7 * DAY, "C", "Catégorie créée", "Oreille relative"),
  ];
}

function seedStats(now: number): GlobalStats {
  const heights = [62, 70, 68, 81, 77, 40, 35, 66, 74, 79, 88, 84, 45, 38];
  return {
    activeStudents: 1284,
    guestStudents: 212,
    teachers: 46,
    classes: 97,
    exercisesPlayed: 38412,
    exercisesTrend: 12,
    liveQuizzes: 61,
    medianTimerSpreadMs: 42,
    daily: heights.map((h, i) => ({ day: now - (heights.length - 1 - i) * DAY, students: Math.round(h * 9.6) })),
    topWorkshops: [
      { name: "Clapback · une main", theme: "Rythme", share: 72 },
      { name: "Intervalles · quinte et quarte", theme: "Intervalles", share: 58 },
      { name: "Écris le nom des notes · clé de sol", theme: "Lecture de notes", share: 51 },
      { name: "Aigu ou grave ?", theme: "Éveil sonore", share: 44 },
    ],
  };
}

export function seedAdmin(now: number) {
  return {
    roadmaps: seedRoadmaps(now),
    courses: [seedCourse(now)],
    banks: [seedBank()],
    collections: seedCollections(now),
    canons: [seedCanon(now)],
    teachers: seedTeachers(now),
    instruments: seedInstruments(),
    reports: seedReports(now),
    journal: seedJournal(now),
    stats: seedStats(now),
  };
}
