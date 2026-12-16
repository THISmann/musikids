import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { LiveSetup } from "@musikids/contracts/internal";
import type { LiveState } from "@musikids/contracts/staff/quiz";
import type { LiveEvent } from "@musikids/contracts/student/contracts";
import { LiveEngine, STUDENT_REACTIONS } from "../src/engine";

/** Quiz de 2 questions « vrai ou faux », 4 élèves, 2 équipes (capitaines s1 et s3). */
function setup(mode: "individual" | "team"): LiveSetup {
  return {
    teacherId: "u-prof",
    teacherName: "Mme Prof",
    quiz: {
      id: "qz-test",
      classId: "c-test",
      className: "Classe test",
      title: "Quiz test",
      status: "open",
      scheduledAt: null,
      settings: { mode, teamAnswer: "captain", teams: "permanent", sound: "devices", speedBonus: false, intermediateRanking: false },
      blocks: [{ id: "b1", sourceId: "durees", kind: "truefalse", icon: "check", title: "Vrai ou faux", detail: "Théorie", count: 2, seconds: 15, points: 100 }],
    },
    players: [
      { id: "s1", firstName: "Léa", tone: "mint", teamId: mode === "team" ? "t1" : null, skill: 0.9 },
      { id: "s2", firstName: "Adam", tone: "peach", teamId: mode === "team" ? "t1" : null, skill: 0.5 },
      { id: "s3", firstName: "Mila", tone: "pink", teamId: mode === "team" ? "t2" : null, skill: 0.5 },
      { id: "s4", firstName: "Hugo", tone: "sand", teamId: mode === "team" ? "t2" : null, skill: 0.5 },
    ],
    teams:
      mode === "team"
        ? [
            { id: "t1", name: "Les Croches", color: "teal", captainId: "s1" },
            { id: "t2", name: "Les Noires", color: "pink", captainId: "s3" },
          ]
        : [],
    presetsOnly: true,
  };
}

interface Harness {
  engine: LiveEngine;
  staff: () => LiveState;
  events: Map<string, LiveEvent[]>;
  statuses: string[];
  join: (id: string) => () => void;
}

function harness(mode: "individual" | "team", options: { demoBots?: boolean; autopilot?: boolean } = {}): Harness {
  const statuses: string[] = [];
  const engine = new LiveEngine(setup(mode), {
    demoBots: options.demoBots ?? false,
    autopilot: options.autopilot ?? false,
    autopilotStartMs: 1000,
    autopilotNextMs: 1000,
    onStatus: (status) => statuses.push(status),
  });
  let last: LiveState | null = null;
  engine.subscribeStaff((state) => (last = state), !options.autopilot);
  const events = new Map<string, LiveEvent[]>();
  const join = (id: string) => {
    events.set(id, []);
    return engine.joinStudent(id, (event) => events.get(id)?.push(event));
  };
  return { engine, staff: () => last as unknown as LiveState, events, statuses, join };
}

const ofType = <T extends LiveEvent["type"]>(events: LiveEvent[] | undefined, type: T) =>
  (events ?? []).filter((e): e is Extract<LiveEvent, { type: T }> => e.type === type);

/** Démarre le quiz et passe le compte à rebours : première question affichée. */
function startQuestion(h: Harness) {
  h.engine.command("start");
  vi.advanceTimersByTime(3500);
  expect(h.staff().phase).toBe("question");
}

describe("LiveEngine", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("quiz individuel : une seule réponse par élève, points à la correction, classement final", () => {
    const h = harness("individual");
    h.join("s1");
    h.join("s2");
    expect(ofType(h.events.get("s1"), "lobby")[0]?.mode).toBe("solo");
    startQuestion(h);
    expect(h.statuses).toEqual(["live"]);

    const q = h.staff().question;
    const right = q?.choices.find((c) => c.correct);
    const wrong = q?.choices.find((c) => !c.correct);
    const start = ofType(h.events.get("s1"), "question_start")[0];
    expect(start?.question.id).toBe("q0");
    // La bonne réponse n'est jamais envoyée aux élèves avant la correction.
    expect(JSON.stringify(start)).not.toContain("correct");

    h.engine.answer("s1", "q0", right?.id ?? "");
    h.engine.answer("s1", "q0", wrong?.id ?? "");
    h.engine.answer("s2", "q0", wrong?.id ?? "");
    h.engine.answer("s9", "q0", right?.id ?? "");
    expect(h.staff().students.find((s) => s.id === "s1")?.answer?.correct).toBe(true);
    expect(ofType(h.events.get("s1"), "answers_count").at(-1)).toMatchObject({ answered: 2, total: 2 });

    h.engine.command("reveal");
    const end = ofType(h.events.get("s1"), "question_end")[0];
    expect(end).toMatchObject({ questionId: "q0", correctId: right?.id, myChoiceId: right?.id });
    expect(h.staff().students.find((s) => s.id === "s1")?.score).toBe(100);
    expect(h.staff().students.find((s) => s.id === "s2")?.score).toBe(0);

    h.engine.command("end");
    expect(h.statuses).toEqual(["live", "done"]);
    expect(ofType(h.events.get("s1"), "quiz_end")[0]).toMatchObject({ rank: 1, score: 1, total: 2 });
    expect(ofType(h.events.get("s2"), "quiz_end")[0]).toMatchObject({ rank: 2, score: 0 });
    h.engine.dispose();
  });

  it("refuse une réponse à une question qui n'est pas en cours", () => {
    const h = harness("individual");
    h.join("s1");
    startQuestion(h);
    const choice = h.staff().question?.choices[0]?.id ?? "";
    h.engine.answer("s1", "q1", choice);
    h.engine.answer("s1", "q0", "choix-inconnu");
    expect(h.staff().students.find((s) => s.id === "s1")?.answer).toBeNull();
    h.engine.dispose();
  });

  it("la pause gèle le chronomètre, la reprise le relance", () => {
    const h = harness("individual");
    h.join("s1");
    startQuestion(h);
    h.engine.command("pause");
    vi.advanceTimersByTime(60_000);
    expect(h.staff().phase).toBe("paused");
    h.engine.command("resume");
    expect(h.staff().phase).toBe("question");
    vi.advanceTimersByTime(16_000);
    expect(h.staff().phase).toBe("reveal");
    h.engine.dispose();
  });

  it("en équipe : seul le capitaine valide, la réponse de l'équipe vaut pour tous ses membres", () => {
    const h = harness("team");
    for (const id of ["s1", "s2", "s3", "s4"]) h.join(id);
    startQuestion(h);
    const q = h.staff().question;
    const right = q?.choices.find((c) => c.correct)?.id ?? "";
    const wrong = q?.choices.find((c) => !c.correct)?.id ?? "";

    h.engine.answer("s2", "q0", wrong);
    expect(ofType(h.events.get("s2"), "team_state").at(-1)?.locked).toBe(false);
    h.engine.propose("s2", "q0", wrong);
    h.engine.answer("s1", "q0", right);
    const team = ofType(h.events.get("s2"), "team_state").at(-1);
    expect(team).toMatchObject({ team: "Les Croches", locked: true, captain: false });
    expect(ofType(h.events.get("s1"), "team_state").at(-1)?.captain).toBe(true);

    // Équipe 2 : pas de validation du capitaine, la proposition la plus votée l'emporte.
    h.engine.propose("s4", "q0", wrong);
    h.engine.command("reveal");
    const scores = Object.fromEntries(h.staff().students.map((s) => [s.id, s.score]));
    expect(scores).toEqual({ s1: 100, s2: 100, s3: 0, s4: 0 });
    expect(ofType(h.events.get("s2"), "question_end")[0]?.myChoiceId).toBe(right);
    expect(ofType(h.events.get("s3"), "question_end")[0]?.myChoiceId).toBe(wrong);
    h.engine.dispose();
  });

  it("n'accepte que les réactions de la liste fermée (pas de texte libre entre enfants)", () => {
    const h = harness("team");
    h.join("s1");
    h.join("s2");
    startQuestion(h);
    h.engine.react("s2", "q0", "un message libre");
    h.engine.react("s2", "q0", STUDENT_REACTIONS[1]);
    const reactions = ofType(h.events.get("s1"), "team_state").at(-1)?.reactions ?? [];
    expect(reactions).toEqual([{ from: "A", text: STUDENT_REACTIONS[1] }]);
    h.engine.dispose();
  });

  it("un élève qui rejoint en cours de question retrouve la question affichée", () => {
    const h = harness("individual");
    h.join("s1");
    startQuestion(h);
    h.join("s2");
    const types = (h.events.get("s2") ?? []).map((e) => e.type);
    expect(types.slice(0, 2)).toEqual(["lobby", "question_start"]);
    h.engine.dispose();
  });

  it("démonstration : les élèves virtuels arrivent et répondent, le pilote automatique enchaîne sans publier de statut", () => {
    // Le hasard des élèves virtuels dépend de l'heure de départ : heure fixe, résultat répétable.
    vi.setSystemTime(new Date("2026-01-05T09:00:02Z"));
    const h = harness("individual", { demoBots: true, autopilot: true });
    h.join("s1");
    vi.advanceTimersByTime(10_000);
    expect(h.staff().students.filter((s) => s.presence === "ready").length).toBeGreaterThan(1);
    vi.advanceTimersByTime(80_000);
    expect(h.engine.phase).toBe("finished");
    expect(ofType(h.events.get("s1"), "question_start").length).toBeGreaterThanOrEqual(2);
    expect(h.statuses).toEqual([]);
    h.engine.dispose();
  });
});
