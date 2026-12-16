import { beforeAll, describe, expect, it } from "vitest";
import { endpoints } from "@musikids/contracts/staff/endpoints";
import { totp } from "@musikids/security/totp";
import { ADMIN, BASE, Client, covered, OTHER_ADMIN, STAFF_ORIGIN, sleep, staffLogin, TEACHER } from "./helpers";

const DAY = 86_400_000;

describe("authentification des adultes", () => {
  it("refuse un mauvais mot de passe en indiquant les essais restants", async () => {
    const client = new Client(STAFF_ORIGIN);
    const res = await client.request<{ error: string; remainingAttempts: number }>("POST", "/v1/auth/staff", { body: { email: TEACHER.email, password: "mauvais-mot-de-passe", remember: false } });
    expect(res.status).toBe(401);
    expect(res.body.error).toBe("invalid_credentials");
    expect(res.body.remainingAttempts).toBe(4);
  });

  it("bloque un compte (même inconnu) après 5 échecs, sans révéler s'il existe", async () => {
    const client = new Client(STAFF_ORIGIN);
    const email = `inconnu-${String(Date.now())}@example.org`;
    const statuses: number[] = [];
    for (let i = 0; i < 6; i++) statuses.push((await client.request("POST", "/v1/auth/staff", { body: { email, password: `faux-${String(i)}`, remember: false } })).status);
    expect(statuses.slice(0, 4)).toEqual([401, 401, 401, 401]);
    expect(statuses.slice(4)).toEqual([423, 423]);
  });

  it("pose un cookie de session HttpOnly SameSite=Strict, sans exposer le jeton de rafraîchissement", async () => {
    const res = await fetch(`${BASE}/v1/auth/staff`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: STAFF_ORIGIN },
      body: JSON.stringify({ ...TEACHER, remember: true }),
    });
    expect(res.status).toBe(200);
    const cookie = res.headers.getSetCookie().find((c) => c.startsWith("mk_staff_rt="));
    expect(cookie).toBeDefined();
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Strict/i);
    expect(cookie).toMatch(/Path=\/v1\/auth/i);
    const body = (await res.json()) as { status: string; session: Record<string, unknown> };
    expect(body.status).toBe("ok");
    expect(JSON.stringify(body)).not.toContain(cookie?.split(";")[0]?.split("=")[1] ?? "§");
  });

  it("fait tourner le jeton de rafraîchissement et détecte sa réutilisation", async () => {
    const client = await staffLogin(TEACHER);
    const first = client.cookie("mk_staff_rt");
    expect(first).toBeTruthy();
    const refreshed = await client.request<{ accessToken: string }>("POST", "/v1/auth/refresh");
    expect(refreshed.status).toBe(200);
    const second = client.cookie("mk_staff_rt");
    expect(second).not.toBe(first);

    // Rejeu de l'ancien cookie (vol supposé), passé la fenêtre de 2 s des onglets simultanés :
    // refusé, et toute la famille de session est révoquée.
    await sleep(2_500);
    const thief = new Client(STAFF_ORIGIN);
    thief.setCookie("mk_staff_rt", first ?? "");
    expect((await thief.request("POST", "/v1/auth/refresh")).status).toBe(401);
    expect((await client.request("POST", "/v1/auth/refresh")).status).toBe(401);
  });

  it("déconnecte : le cookie est effacé et ne rafraîchit plus", async () => {
    const client = await staffLogin(TEACHER);
    const cookie = client.cookie("mk_staff_rt") ?? "";
    expect((await client.request("POST", "/v1/auth/logout")).status).toBeLessThan(300);
    const replay = new Client(STAFF_ORIGIN);
    replay.setCookie("mk_staff_rt", cookie);
    expect((await replay.request("POST", "/v1/auth/refresh")).status).toBe(401);
  });

  it("impose la double authentification aux administrateurs et refuse un code faux", async () => {
    const client = new Client(STAFF_ORIGIN);
    const res = await client.request<{ status: string; challengeId: string }>("POST", "/v1/auth/staff", { body: { ...ADMIN, remember: false } });
    expect(res.body.status).toBe("2fa");
    const wrong = await client.request<{ error: string }>("POST", "/v1/auth/staff/2fa", { body: { challengeId: res.body.challengeId, code: "000000" } });
    expect(wrong.status).toBe(400);
    expect(wrong.body.error).toBe("invalid_code");
  });

  it("répond de la même façon à une demande de réinitialisation, que le compte existe ou non", async () => {
    const client = new Client(STAFF_ORIGIN);
    const known = await client.request("POST", "/v1/auth/password-reset", { body: { email: TEACHER.email } });
    const unknown = await client.request("POST", "/v1/auth/password-reset", { body: { email: "personne@example.org" } });
    expect(known.status).toBe(unknown.status);
  });
});

describe("espace enseignant : tous les points d'accès", () => {
  let t: Client;
  let newClassId = "";
  let categoryId = "";
  let homeworkId = "";

  beforeAll(async () => {
    t = await staffLogin(TEACHER);
  });

  it("refuse l'administration à un enseignant", async () => {
    expect((await t.call("admin.teachers", {})).status).toBe(403);
    expect((await t.call("admin.stats", {})).status).toBe(403);
  });

  it("tableau de bord, classes et détail", async () => {
    const dash = await t.ok("teacher.dashboard", {});
    expect(dash.classes.length).toBeGreaterThan(0);
    const classes = await t.ok("teacher.classes", {});
    expect(classes.map((c) => c.id)).toContain("c-initiation-1");
    const detail = await t.ok("teacher.class", { classId: "c-initiation-1" });
    expect(detail.students.some((s) => s.code === "LEA-4821")).toBe(true);
    expect(detail.teams.length).toBe(4);
  });

  it("ne voit pas la classe d'un autre et valide ses entrées", async () => {
    expect((await t.call("teacher.class", { classId: "classe-d-un-autre" })).status).toBe(404);
    expect((await t.call("teacher.class.create", { name: "", year: "2026", level: "initiation", instrument: "piano", color: "teal", illustration: "piano", schedule: "x", coTeacherEmail: "" })).status).toBe(422);
  });

  it("crée et modifie une classe", async () => {
    const created = await t.ok("teacher.class.create", { name: "Chorale du mardi", year: "2026-2027", level: "initiation", instrument: "voice", color: "lilac", illustration: "recorder", schedule: "Mardi 18 h", coTeacherEmail: "" });
    newClassId = created.id;
    const updated = await t.ok("teacher.class.update", { classId: newClassId, ranking: true, chatMode: "text" });
    expect(updated.ranking).toBe(true);
  });

  it("ajoute un élève par son code, le déplace, régénère son secret, le retire", async () => {
    const lookup = await t.ok("teacher.student.lookup", { classId: newClassId, code: "LOU-2468" });
    expect(lookup.firstName).toBe("Lou");
    const added = await t.ok("teacher.student.add", { classId: newClassId, code: "LOU-2468", notifyParent: false });
    expect(added.code).toBe("LOU-2468");
    const secret = await t.ok("teacher.student.regenerateSecret", { classId: newClassId, studentId: added.id });
    expect(secret.images).toHaveLength(3);
    await t.ok("teacher.student.logoutDevices", { classId: newClassId, studentId: added.id });
    await t.ok("teacher.student.remind", { studentId: added.id });
    await t.ok("teacher.student.move", { classId: newClassId, studentId: added.id, targetClassId: "c-initiation-2" });
    const moved = await t.ok("teacher.class", { classId: "c-initiation-2" });
    expect(moved.students.some((s) => s.id === added.id)).toBe(true);
    await t.ok("teacher.student.remove", { classId: "c-initiation-2", studentId: added.id });
  });

  it("refuse un élève dont l'inscription attend la validation parentale", async () => {
    const res = await t.call("teacher.student.add", { classId: newClassId, code: "PAU-1357", notifyParent: false });
    expect([403, 409, 422]).toContain(res.status);
  });

  it("équipes, groupes, annonces et journal du salon", async () => {
    const detail = await t.ok("teacher.class", { classId: "c-initiation-2" });
    const team = await t.ok("teacher.team.create", { classId: "c-initiation-2", name: "Les Dièses" });
    const memberIds = detail.students.slice(0, 2).map((s) => s.id);
    const updated = await t.ok("teacher.team.update", { classId: "c-initiation-2", teamId: team.id, name: "Les Bémols", memberIds, captainId: memberIds[0] ?? null });
    expect(updated.name).toBe("Les Bémols");
    await t.ok("teacher.teams.shuffle", { classId: "c-initiation-2" });
    const afterShuffle = await t.ok("teacher.class", { classId: "c-initiation-2" });
    const anyTeam = afterShuffle.teams[0];
    if (anyTeam) await t.ok("teacher.team.delete", { classId: "c-initiation-2", teamId: anyTeam.id });
    const group = await t.ok("teacher.group.create", { classId: "c-initiation-2", name: "Lecture à revoir", memberIds, origin: null });
    await t.ok("teacher.group.delete", { classId: "c-initiation-2", groupId: group.id });
    const announcement = await t.ok("teacher.announcement.create", { classId: "c-initiation-1", text: "Répétition générale jeudi à 17 h.", emailParents: false });
    expect(announcement.text).toContain("Répétition");
    const log = await t.ok("teacher.chatLog", { classId: "c-initiation-1" });
    expect(Array.isArray(log)).toBe(true);
  });

  it("catalogue : thèmes, catégories, favoris, suivi de feuille de route", async () => {
    const themes = await t.ok("catalog.themes", {});
    expect(themes.length).toBeGreaterThan(0);
    const categories = await t.ok("catalog.categories", {});
    categoryId = categories[0]?.id ?? "";
    expect(categoryId).not.toBe("");
    const category = await t.ok("catalog.category", { categoryId });
    expect(category.id).toBe(categoryId);
    await t.ok("catalog.favorite", { categoryId, favorite: true });
    const favorites = await t.ok("catalog.categories", { favorites: true });
    expect(favorites.some((c) => c.id === categoryId)).toBe(true);
    const tracking = await t.ok("teacher.roadmap", { roadmapId: "rm-solfege-init1", classId: "c-initiation-1" });
    expect(tracking.roadmap.id).toBe("rm-solfege-init1");
  });

  it("devoirs : affectation, liste, résultats, correction manuelle, à refaire", async () => {
    const now = Date.now();
    const assigned = await t.ok("teacher.assign", {
      items: [{ type: "category", id: categoryId }],
      levels: [1],
      questionCount: 10,
      freeze: false,
      form: "homework",
      classId: "c-initiation-1",
      groupId: null,
      publishAt: now,
      dueAt: now + 7 * DAY,
      attempts: 2,
      keep: "best",
      scale: "stars",
      instructions: "Deux essais maximum.",
      voiceInstruction: false,
      draft: false,
    });
    homeworkId = assigned.homeworkId ?? "";
    expect(homeworkId).not.toBe("");
    const list = await t.ok("teacher.homework.list", { classId: "c-initiation-1" });
    expect(list.items.some((h) => h.id === homeworkId)).toBe(true);
    // Un devoir tout juste publié n'a pas encore de résultats.
    expect((await t.call("teacher.homework.results", { homeworkId })).status).toBe(404);
    const graded = list.items.find((h) => h.hasResults);
    expect(graded).toBeDefined();
    const results = await t.ok("teacher.homework.results", { homeworkId: graded?.id ?? "" });
    const row = results.rows.find((r) => r.cells.some((c) => c !== null));
    expect(row).toBeDefined();
    const question = row?.cells.findIndex((c) => c !== null) ?? 0;
    const target = { homeworkId: results.homework.id, studentId: row?.studentId ?? "", question };
    // Une question vaut 4 points au plus : au-delà, la correction manuelle est refusée.
    expect((await t.call("teacher.homework.override", { ...target, score: 5, reason: "Trop" })).status).toBe(422);
    await t.ok("teacher.homework.override", { ...target, score: 4, reason: "Réponse acceptée à l'oral" });
    const after = await t.ok("teacher.homework.results", { homeworkId: results.homework.id });
    expect(after.rows.find((r) => r.studentId === target.studentId)?.overrides[String(question)]?.score).toBe(4);
    const redo = await t.ok("teacher.homework.redo", { homeworkId: results.homework.id });
    expect(redo.homeworkId).toBeTruthy();
  });

  it("corrections des enregistrements", async () => {
    const queue = await t.ok("teacher.corrections", {});
    const correction = queue.pending[0];
    expect(correction).toBeDefined();
    if (!correction) return;
    await t.ok("teacher.correction.publish", {
      correctionId: correction.id,
      skills: Object.fromEntries(correction.skills.map((s) => [s, "acquired" as const])),
      stars: 4,
      comment: "Très belle justesse, continue comme ça !",
      voiceCommentSec: 0,
      outcome: "published",
    });
    const after = await t.ok("teacher.corrections", {});
    expect(after.pending.some((c) => c.id === correction.id)).toBe(false);
  });

  it("quiz en direct : liste, création, composition, ouverture", async () => {
    const quizzes = await t.ok("teacher.quizzes", {});
    expect(quizzes.some((q) => q.id === "qz-jeudi")).toBe(true);
    await t.ok("teacher.quiz", { quizId: "qz-jeudi" });
    const sources = await t.ok("teacher.quiz.sources", {});
    const source = sources[0];
    expect(source).toBeDefined();
    const quiz = await t.ok("teacher.quiz.create", { classId: "c-initiation-2", title: "Quiz de rentrée" });
    const updated = await t.ok("teacher.quiz.update", {
      quizId: quiz.id,
      title: "Quiz de la rentrée",
      blocks: [{ id: "b-test-1", sourceId: source?.id ?? "", kind: source?.kind ?? "duration", icon: "music", title: source?.title ?? "Durées", detail: "3 questions", count: 3, seconds: 20, points: 100 }],
    });
    expect(updated.blocks).toHaveLength(1);
    const bad = await t.call("teacher.quiz.update", { quizId: quiz.id, blocks: [{ id: "b-x", sourceId: "source-inexistante", kind: "duration", icon: "music", title: "x", detail: "x", count: 1, seconds: 20, points: 100 }] });
    expect([404, 422]).toContain(bad.status);
    const opened = await t.ok("teacher.quiz.open", { quizId: quiz.id });
    expect(opened.status).toBe("open");
  });

  it("statistiques de classe", async () => {
    const stats = await t.ok("teacher.stats", { classId: "c-initiation-1", period: "month" });
    expect(stats).toBeTruthy();
  });

  it("compte : profil, mot de passe, double authentification", async () => {
    const me = await t.ok("me.update", { displayName: "M. Pierre Martin" });
    expect(me.displayName).toBe("M. Pierre Martin");
    expect((await t.call("me.password", { current: "mauvais", next: "Nouveau-Solfege-2027!" })).status).toBeGreaterThanOrEqual(400);
    await t.ok("me.password", { current: TEACHER.password, next: "Nouveau-Solfege-2027!" });
    await t.ok("me.password", { current: "Nouveau-Solfege-2027!", next: TEACHER.password });
    const setup = await t.ok("me.twoFactor.setup", {});
    const enabled = await t.ok("me.twoFactor.enable", { code: await totp(setup.secret) });
    expect(enabled.twoFactorEnabled).toBe(true);
    const disabled = await t.ok("me.twoFactor.disable", { password: TEACHER.password });
    expect(disabled.twoFactorEnabled).toBe(false);
    await t.ok("me.update", { displayName: "M. Martin" });
  });
});

describe("administration : tous les points d'accès", () => {
  let a: Client;

  beforeAll(async () => {
    a = await staffLogin(ADMIN);
  });

  it("refuse l'espace enseignant à un administrateur", async () => {
    expect((await a.call("teacher.classes", {})).status).toBe(403);
  });

  it("feuilles de route : liste, détail, création, modification, publication bloquée", async () => {
    const roadmaps = await a.ok("admin.roadmaps", {});
    expect(roadmaps.some((r) => r.id === "rm-solfege-init1")).toBe(true);
    await a.ok("admin.roadmap", { roadmapId: "rm-solfege-init1" });
    const created = await a.ok("admin.roadmap.create", { module: "piano", name: "Piano débutant (test)", source: "blank", duplicateOf: null, json: null });
    const updated = await a.ok("admin.roadmap.update", { roadmapId: created.id, addStep: "Les touches blanches", passScore: 7 });
    expect(updated.passScore).toBe(7);
    // Banque de 14 questions pour une étape : en dessous du minimum, la publication est refusée.
    const blocked = await a.call("admin.roadmap.publish", { roadmapId: "rm-solfege-init1", note: "Nouvelle version", notifyTeachers: false, scheduleAt: null });
    expect([409, 422]).toContain(blocked.status);
  });

  it("cours et banques de questions", async () => {
    const courses = await a.ok("admin.courses", {});
    const summary = courses[0];
    expect(summary).toBeDefined();
    const course = await a.ok("admin.course", { courseId: summary?.id ?? "" });
    await a.ok("admin.course.update", { courseId: course.id, activities: course.activities });
    const bank = await a.ok("admin.questionBank", { bankId: "bank-init1-7" });
    const sample = bank.questions[0];
    expect(sample).toBeDefined();
    if (!sample) return;
    const { successRate: _s, status: _st, insight: _i, ...question } = sample;
    const saved = await a.ok("admin.question.save", { bankId: bank.id, question: { ...question, id: null, prompt: "Combien de temps dure une noire pointée ?" } });
    expect(saved.questions.length).toBe(bank.questions.length + 1);
    const added = saved.questions.find((q) => q.prompt.includes("pointée"));
    const removed = await a.ok("admin.question.delete", { bankId: bank.id, questionId: added?.id ?? "" });
    expect(removed.questions.length).toBe(bank.questions.length);
    await a.ok("admin.workshops", {});
  });

  it("catalogue, exercices, recueils et canons", async () => {
    const themes = await a.ok("admin.themes", {});
    const theme = themes[0];
    expect(theme).toBeDefined();
    const saved = await a.ok("admin.category.save", { themeId: theme?.id ?? "", id: null, name: "Pulsation en groupe", description: "Garder le tempo ensemble.", ages: [7, 9], order: 9, tone: "mint", workshops: false, free: true });
    expect(saved.flatMap((t) => t.categories).some((c) => c.name === "Pulsation en groupe")).toBe(true);
    const exerciseIds = themes.flatMap((t) => t.categories.flatMap((c) => c.exerciseIds));
    let edited = false;
    for (const exerciseId of exerciseIds) {
      const exercise = await a.ok("admin.exercise", { exerciseId });
      if (!exercise.params) continue;
      const result = await a.ok("admin.exercise.save", { exerciseId, title: exercise.title, params: exercise.params, publish: false });
      expect(result.draftVersion).not.toBeNull();
      edited = true;
      break;
    }
    expect(edited).toBe(true);
    const collections = await a.ok("admin.collections", {});
    expect(collections.length).toBeGreaterThan(0);
    // Règle des quatre yeux : l'auteur d'une saisie ne peut pas la valider lui-même.
    expect((await a.call("admin.collection.verify", { collectionId: "col-tableau", entryId: "tab-14-1", action: "verify" })).status).toBe(403);
    const other = await staffLogin(OTHER_ADMIN);
    const verified = await other.ok("admin.collection.verify", { collectionId: "col-tableau", entryId: "tab-14-1", action: "verify" });
    expect(verified.find((c) => c.id === "col-tableau")?.entries.find((e) => e.id === "tab-14-1")?.verification).toBe("verified");
    const canon = await a.ok("admin.canon", { canonId: "canon-42" });
    const tempo = canon.tempo === 90 ? 96 : 90;
    expect((await a.ok("admin.canon.save", { canonId: "canon-42", tempo })).tempo).toBe(tempo);
  });

  it("comptes enseignants et instruments", async () => {
    const teachers = await a.ok("admin.teachers", {});
    expect(teachers.some((x) => x.name === "Hélène Petit")).toBe(true);
    const invited = await a.ok("admin.teacher.invite", { name: "Julie Bernard", email: `j.bernard.${String(Date.now())}@example.org`, school: "Conservatoire de Lyon" });
    expect(invited.status).toBe("invited");
    await a.ok("admin.teacher.update", { teacherId: invited.id, action: "resend" });
    const deleted = await a.ok("admin.teacher.update", { teacherId: invited.id, action: "delete", transferTo: null });
    expect(deleted.status).toBe("deleted");
    const instruments = await a.ok("admin.instruments", {});
    const instrument = instruments[0];
    expect(instrument).toBeDefined();
    const patched = await a.ok("admin.instrument.update", { instrumentId: instrument?.id ?? "", transposedDisplay: !instrument?.transposedDisplay });
    expect(patched.transposedDisplay).toBe(!instrument?.transposedDisplay);
  });

  it("modération, statistiques et journal (alimenté par les autres services)", async () => {
    const reports = await a.ok("admin.moderation", {});
    expect(reports.length).toBeGreaterThan(0);
    const resolved = await a.ok("admin.moderation.resolve", { reportId: "r-filtre", action: "reactions-only" });
    expect(resolved.find((r) => r.id === "r-filtre")?.status).toBe("closed");
    expect((await a.call("admin.moderation.resolve", { reportId: "r-filtre", action: "close" })).status).toBe(409);
    await a.ok("admin.stats", {});
    // Les actions faites plus haut dans d'autres services arrivent au journal par leur boîte d'envoi.
    let actions: string[] = [];
    for (let i = 0; i < 20; i++) {
      actions = (await a.ok("admin.journal", { limit: 100 })).map((e) => `${e.action} ${e.target}`);
      if (actions.some((x) => x.includes("Julie Bernard")) && actions.some((x) => x.includes("Pulsation en groupe"))) break;
      await sleep(500);
    }
    expect(actions.some((x) => x.includes("Salon limité aux réactions"))).toBe(true);
    expect(actions.some((x) => x.includes("Julie Bernard"))).toBe(true);
    expect(actions.some((x) => x.includes("Pulsation en groupe"))).toBe(true);
  });
});

describe("couverture", () => {
  it("chaque point d'accès de la table a été appelé à travers la passerelle", () => {
    const missing = Object.keys(endpoints).filter((name) => !covered.has(name));
    expect(missing).toEqual([]);
  });
});
