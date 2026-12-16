/**
 * Test opérationnel de bout en bout, joué contre la pile docker-compose via
 * la passerelle (127.0.0.1:8787), comme les navigateurs.
 *
 * Scénario métier complet :
 *   1. l'administratrice crée un compte enseignant (invitation) ;
 *   2. un enfant crée son compte élève (auto-inscription + consentement parent) ;
 *   3. l'enseignant crée une classe et y rattache l'élève via son code ;
 *   4. l'enseignant donne un devoir (enregistrement) à la classe ;
 *   5. l'élève rend le devoir depuis son application ;
 *   6. l'enseignant corrige et publie son retour ;
 *   7. l'élève voit sa note et le commentaire.
 *
 * Puis on vérifie les garde-fous ajoutés à l'audit sécurité (API6) :
 *   - un rendu déjà corrigé ne peut plus être remplacé ;
 *   - le nombre d'essais fixé par l'enseignant est respecté ;
 *   - la progression ne s'écrit que sur de vraies étapes du cursus.
 *
 * Prérequis : identity démarré avec PARENT_AUTO_VALIDATE_MS > 0 (le parent
 * « valide » après ce délai, ce qui simule le clic sur le lien e-mail).
 *
 *   npx tsx tests/operational/scenario.ts
 */
import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { ClassroomsSchema } from "@musikids/contracts/student/contracts";
import { endpoints } from "@musikids/contracts/staff/endpoints";
import { ADMIN, BASE, Client, STUDENT_ORIGIN, TEACHER, sleep, staffLogin } from "../system/helpers";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const OUT = join(ROOT, "tests", "operational", "out");

/** En-tête WebM minimal mais au format reconnu par le contrôle de signature. */
const WEBM = new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, ...new Array<number>(4096).fill(0)]);

interface Check {
  step: string;
  ok: boolean;
  detail: string;
}
const checks: Check[] = [];
let stepNo = 0;

function record(step: string, ok: boolean, detail: string): void {
  stepNo += 1;
  const label = `${String(stepNo).padStart(2, "0")}. ${step}`;
  checks.push({ step: label, ok, detail });
  console.log(`${ok ? "ok  " : "ÉCHEC"} ${label}${detail ? ` — ${detail}` : ""}`);
}

/** Exécute une étape ; capture l'échec sans arrêter tout le scénario. */
async function check(step: string, fn: () => Promise<string>): Promise<void> {
  try {
    record(step, true, await fn());
  } catch (err) {
    record(step, false, (err as Error).message.split("\n")[0] ?? "");
  }
}

function assert(cond: unknown, message: string): asserts cond {
  if (!cond) throw new Error(message);
}

/** Inscription d'un élève (auto-inscription PWA). Renvoie le code généré. */
async function signupStudent(client: Client, firstName: string): Promise<{ code: string; images: string[] }> {
  const images = ["sun", "fish", "star"];
  const slug = firstName.normalize("NFD").replace(/[^a-zA-Z]/g, "").toLowerCase() || "eleve";
  const res = await client.request<{ profile?: { code: string; accountStatus: string }; message?: string }>("POST", "/v1/students", {
    origin: STUDENT_ORIGIN,
    body: {
      firstName,
      avatar: "star",
      age: 8,
      instrument: "piano",
      level: "initiation",
      interests: ["Piano", "Rythme"],
      naming: "latin",
      images,
      parentEmail: `parent.${slug}.${Date.now().toString(36).slice(-5)}@exemple.fr`,
      parentConsent: true,
    },
  });
  assert(res.status === 200 && res.body.profile, `inscription élève → ${String(res.status)} ${JSON.stringify(res.body)}`);
  return { code: res.body.profile.code, images };
}

async function studentLoginWith(code: string, images: string[]): Promise<Client> {
  const client = new Client(STUDENT_ORIGIN);
  const res = await client.request<{ accessToken?: string; profile?: { accountStatus: string }; message?: string }>("POST", "/v1/auth/student", { body: { code, images } });
  assert(res.status === 200 && res.body.accessToken, `connexion élève → ${String(res.status)} ${JSON.stringify(res.body)}`);
  client.token = res.body.accessToken;
  return client;
}

function recordingForm(homeworkId: string): FormData {
  const form = new FormData();
  form.set("meta", JSON.stringify({ kind: "recording", homeworkId, durationMs: 11_000 }));
  form.set("audio", new Blob([WEBM], { type: "audio/webm" }), "take.webm");
  return form;
}

async function main(): Promise<void> {
  const unique = Date.now().toString(36).slice(-5);
  const DAY = 86_400_000;

  // ---------------------------------------------------------------- Comptes
  const admin = await staffLogin(ADMIN);
  const newTeacherEmail = `prof.operationnel.${unique}@tilleuls-musique.fr`;

  let invitedId = "";
  await check("L'administratrice crée un compte enseignant (invitation)", async () => {
    const account = await admin.ok("admin.teacher.invite", { name: "Opé Testeur", email: newTeacherEmail, school: "École des Tilleuls" });
    invitedId = account.id;
    assert(account.status === "invited", `statut inattendu : ${account.status}`);
    const listed = await admin.ok("admin.teachers", {});
    assert(listed.some((t) => t.id === account.id && t.email === newTeacherEmail), "le compte créé n'apparaît pas dans la liste");
    return `compte ${account.id} créé, statut « invité »`;
  });

  await check("Le prof invité ne peut pas se connecter avant d'activer son lien e-mail", async () => {
    const guest = new Client("http://127.0.0.1:4301");
    const res = await guest.request("POST", "/v1/auth/staff", { body: { email: newTeacherEmail, password: "PeuImporte-2026!", remember: false } });
    assert(res.status !== 200, `la connexion aurait dû être refusée (reçu ${String(res.status)})`);
    return `connexion refusée (${String(res.status)}) tant que l'invitation n'est pas activée`;
  });

  let studentCode = "";
  let studentImages: string[] = [];
  const studentName = "Noé";
  await check("L'enfant crée son compte élève (auto-inscription + consentement parent)", async () => {
    const pwa = new Client(STUDENT_ORIGIN);
    const { code, images } = await signupStudent(pwa, studentName);
    studentCode = code;
    studentImages = images;
    return `compte élève créé, code ${code} (en attente de validation parentale)`;
  });

  // Le parent « valide » après PARENT_AUTO_VALIDATE_MS ; une reconnexion applique la validation.
  await check("Le parent valide le compte (le compte devient actif)", async () => {
    let status = "pending_parent";
    for (let i = 0; i < 20 && status !== "active"; i++) {
      await sleep(1_000);
      const session = await new Client(STUDENT_ORIGIN).request<{ profile?: { accountStatus: string } }>("POST", "/v1/auth/student", { body: { code: studentCode, images: studentImages } });
      status = session.body.profile?.accountStatus ?? status;
    }
    assert(status === "active", "le compte élève n'a pas été validé à temps");
    return "compte élève actif";
  });

  // ---------------------------------------------------------- Parcours prof
  const teacher = await staffLogin(TEACHER);
  let classId = "";
  await check("L'enseignant crée une classe", async () => {
    const cls = await teacher.ok("teacher.class.create", {
      name: `Classe Opé ${unique}`,
      year: "2026-2027",
      level: "initiation",
      instrument: "piano",
      color: "teal",
      illustration: "piano",
      schedule: "Mardi 17h",
      coTeacherEmail: "",
    });
    classId = cls.id;
    return `classe ${cls.id} créée`;
  });

  let studentId = "";
  await check("L'enseignant rattache l'élève à la classe via son code", async () => {
    const found = await teacher.ok("teacher.student.lookup", { classId, code: studentCode });
    assert(found.parentValidated, "l'élève n'est pas validé côté parent");
    const added = await teacher.ok("teacher.student.add", { classId, code: studentCode, notifyParent: false });
    studentId = added.id;
    const detail = await teacher.ok("teacher.class", { classId });
    assert(detail.students.some((s) => s.id === added.id), "l'élève n'est pas dans la classe");
    return `élève ${added.firstName} (${added.code}) rattaché à la classe`;
  });

  const categories = await teacher.ok("catalog.categories", {});
  const categoryId = categories[0]?.id ?? "";
  assert(categoryId, "aucune catégorie de catalogue disponible");

  let recordingId = "";
  await check("L'enseignant donne un devoir (enregistrement) à la classe", async () => {
    const now = Date.now();
    const assigned = await teacher.ok("teacher.assign", {
      items: [{ type: "category", id: categoryId }],
      levels: [1],
      questionCount: 5,
      freeze: false,
      form: "recording",
      classId,
      groupId: null,
      publishAt: now,
      dueAt: now + 7 * DAY,
      attempts: 2,
      keep: "best",
      scale: "stars",
      instructions: "Enregistre-toi en chantant la mélodie.",
      voiceInstruction: false,
      draft: false,
    });
    recordingId = assigned.homeworkId ?? "";
    assert(recordingId, "aucun identifiant de devoir renvoyé");
    return `devoir d'enregistrement ${recordingId} donné (2 essais)`;
  });

  // ------------------------------------------------------- Parcours élève
  const student = await studentLoginWith(studentCode, studentImages);
  await check("L'élève voit le devoir dans son application", async () => {
    const classes = ClassroomsSchema.parse((await student.request("GET", "/v1/me/classes")).body);
    const item = classes.flatMap((c) => c.items).find((i) => i.id === recordingId);
    assert(item, "le devoir n'apparaît pas chez l'élève");
    assert(item.status === "todo", `statut inattendu : ${item.status}`);
    return "devoir visible, statut « à faire »";
  });

  await check("L'élève rend le devoir (enregistrement audio)", async () => {
    const res = await student.request<{ message?: string }>("POST", `/v1/me/homework/${recordingId}/submission`, { raw: recordingForm(recordingId) });
    assert(res.status === 204, `rendu refusé → ${String(res.status)} ${JSON.stringify(res.body)}`);
    return "enregistrement rendu (204)";
  });

  // ------------------------------------------------- Correction par le prof
  let correctionId = "";
  await check("L'enseignant trouve le rendu en attente de correction", async () => {
    const queue = await teacher.ok("teacher.corrections", {});
    const correction = queue.pending.find((c) => c.homeworkId === recordingId && c.studentId === studentId);
    assert(correction, "le rendu n'est pas dans la file de correction");
    correctionId = correction.id;
    return `rendu ${correction.id} de ${correction.firstName} en attente (essai ${String(correction.attempt)}/${String(correction.attemptsAllowed)})`;
  });

  await check("L'enseignant corrige et publie son retour", async () => {
    const queue = await teacher.ok("teacher.corrections", {});
    const correction = queue.pending.find((c) => c.id === correctionId);
    assert(correction, "rendu introuvable");
    const skills = Object.fromEntries(correction.skills.map((s) => [s, "acquired" as const]));
    const res = await teacher.ok("teacher.correction.publish", {
      correctionId,
      skills,
      stars: 3,
      comment: "Très juste et bien en rythme, bravo !",
      voiceCommentSec: 0,
      outcome: "published",
    });
    assert(res.ok, "publication refusée");
    return "correction publiée (3 ★)";
  });

  await check("L'élève voit sa note et le commentaire du professeur", async () => {
    const classes = ClassroomsSchema.parse((await student.request("GET", "/v1/me/classes")).body);
    const item = classes.flatMap((c) => c.items).find((i) => i.id === recordingId);
    assert(item, "le devoir a disparu");
    assert(item.status === "graded", `statut inattendu : ${item.status}`);
    assert(item.feedback && item.feedback.stars === 3, "retour enseignant absent");
    return `statut « corrigé » · note ${item.grade ?? "?"} · « ${item.feedback?.text ?? ""} »`;
  });

  // -------------------------------------- Garde-fous de l'audit sécurité
  await check("API6 : un rendu déjà corrigé ne peut plus être remplacé", async () => {
    const res = await student.request<{ message?: string }>("POST", `/v1/me/homework/${recordingId}/submission`, { raw: recordingForm(recordingId) });
    assert(res.status === 409, `aurait dû être refusé (409), reçu ${String(res.status)}`);
    assert(/corrigé/i.test(res.body.message ?? ""), `message inattendu : ${res.body.message ?? ""}`);
    return `rejeté (409 · « ${res.body.message ?? ""} »)`;
  });

  await check("API6 : le nombre d'essais fixé par l'enseignant est respecté", async () => {
    const now = Date.now();
    const assigned = await teacher.ok("teacher.assign", {
      items: [{ type: "category", id: categoryId }],
      levels: [1],
      questionCount: 5,
      freeze: false,
      form: "recording",
      classId,
      groupId: null,
      publishAt: now,
      dueAt: now + 7 * DAY,
      attempts: 1,
      keep: "best",
      scale: "stars",
      instructions: "Un seul essai.",
      voiceInstruction: false,
      draft: false,
    });
    const hwId = assigned.homeworkId ?? "";
    assert(hwId, "devoir à un essai non créé");
    const first = await student.request("POST", `/v1/me/homework/${hwId}/submission`, { raw: recordingForm(hwId) });
    assert(first.status === 204, `1er rendu → ${String(first.status)}`);
    const second = await student.request<{ message?: string }>("POST", `/v1/me/homework/${hwId}/submission`, { raw: recordingForm(hwId) });
    assert(second.status === 409, `2e rendu aurait dû être refusé, reçu ${String(second.status)}`);
    assert(/essais/i.test(second.body.message ?? ""), `message inattendu : ${second.body.message ?? ""}`);
    return `2e rendu rejeté (409 · « ${second.body.message ?? ""} »)`;
  });

  await check("API6 : la progression refuse une étape qui n'existe pas", async () => {
    const bad = await student.request<{ message?: string }>("POST", "/v1/me/progress/solfege-99", { body: { score: 10 } });
    assert(bad.status === 404, `étape fictive acceptée (reçu ${String(bad.status)})`);
    const good = await student.request("POST", "/v1/me/progress/solfege-1", { body: { score: 9 } });
    assert(good.status === 200, `étape réelle refusée (reçu ${String(good.status)})`);
    return "solfege-99 refusée (404), solfege-1 acceptée (200)";
  });

  // --------------------------------------------------------------- Rapport
  const passed = checks.filter((c) => c.ok).length;
  const failed = checks.length - passed;
  const now = new Date();
  const lines = [
    "# Test opérationnel — parcours complet élève ↔ enseignant",
    "",
    `- **Date** : ${now.toLocaleString("fr-FR")}`,
    `- **Cible** : passerelle ${BASE} (pile docker-compose, données de démonstration)`,
    `- **Résultat** : ${String(passed)}/${String(checks.length)} étapes réussies${failed ? ` — ${String(failed)} échec(s)` : " — tout est vert"}`,
    "",
    "## Comptes et objets créés pendant le test",
    "",
    `- Compte enseignant invité : \`${newTeacherEmail}\` (id \`${invitedId}\`, statut « invité »)`,
    `- Compte élève auto-inscrit : ${studentName}, code \`${studentCode}\` (id \`${studentId}\`)`,
    `- Classe : \`${classId}\``,
    `- Devoir d'enregistrement corrigé : \`${recordingId}\``,
    "",
    "## Déroulé",
    "",
    "| # | Étape | Résultat | Détail |",
    "| --- | --- | --- | --- |",
    ...checks.map((c) => `| ${c.step.split(".")[0] ?? ""} | ${c.step.replace(/^\d+\.\s*/, "")} | ${c.ok ? "✅" : "❌"} | ${c.detail} |`),
    "",
    "## Fonctionnalités vérifiées",
    "",
    "- Création de compte enseignant par invitation (et refus de connexion avant activation).",
    "- Création de compte élève par auto-inscription avec consentement parental, puis validation.",
    "- Création d'une classe et rattachement d'un élève par son code.",
    "- Affectation d'un devoir d'enregistrement, rendu par l'élève, correction et publication par l'enseignant.",
    "- Affichage de la note et du commentaire côté élève.",
    "- Garde-fous de l'audit OWASP API6 : rendu corrigé non remplaçable, nombre d'essais respecté, progression bornée au cursus réel.",
    "",
  ];
  await mkdir(OUT, { recursive: true });
  await writeFile(join(OUT, "rapport.md"), lines.join("\n"), "utf8");

  console.log(`\n${passed}/${checks.length} étapes réussies. Rapport : tests/operational/out/rapport.md`);
  if (failed) process.exitCode = 1;
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
