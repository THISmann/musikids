import { describe, expect, it } from "vitest";
import { LiveStateSchema, type LiveState } from "@musikids/contracts/staff/quiz";
import { LiveEventSchema, type LiveQuestion } from "@musikids/contracts/student/contracts";
import { sleep, staffLogin, STAFF_ORIGIN, STUDENT_ORIGIN, studentLogin, TEACHER, TestSocket } from "./helpers";

type Msg = Record<string, unknown>;
const isState = (phase?: LiveState["phase"]) => (m: Msg) => m.type === "state" && (!phase || (m.state as LiveState).phase === phase);

describe("quiz en direct (WebSocket via la passerelle)", () => {
  it("refuse une origine inconnue dès l'ouverture", async () => {
    const socket = new TestSocket("/v1/live/quiz-jeudi", "https://evil.example");
    await expect(socket.opened()).rejects.toThrow(/403/);
  });

  it("ferme une connexion qui ne s'authentifie pas, ou avec un jeton invalide", async () => {
    const silent = new TestSocket("/v1/live/quiz-jeudi", STUDENT_ORIGIN);
    await silent.opened();
    silent.send({ type: "answer", questionId: "q0", choiceId: "c0" });
    expect((await silent.closedWith()).code).toBe(4401);

    const forged = new TestSocket("/v1/live/quiz-jeudi", STUDENT_ORIGIN);
    await forged.opened();
    forged.send({ type: "auth", token: "x".repeat(40) });
    expect((await forged.closedWith()).code).toBe(4401);
  });

  it("refuse un élève sur le pilotage, et un enseignant sur le quiz d'un autre", async () => {
    const lea = await studentLogin();
    const control = new TestSocket("/v1/live/qz-jeudi/control", STAFF_ORIGIN);
    await control.opened();
    control.send({ type: "auth", token: lea.token });
    expect((await control.closedWith()).code).toBe(4403);

    const teacher = await staffLogin(TEACHER);
    const unknown = new TestSocket("/v1/live/quiz-inexistant/control", STAFF_ORIGIN);
    await unknown.opened();
    unknown.send({ type: "auth", token: teacher.token });
    expect((await unknown.closedWith()).code).toBe(4404);
  });

  it("pilotage par l'enseignant : salle d'attente, élèves virtuels, questions, classement", async () => {
    const teacher = await staffLogin(TEACHER);
    await teacher.ok("teacher.quiz.open", { quizId: "qz-jeudi" });
    const control = new TestSocket("/v1/live/qz-jeudi/control", STAFF_ORIGIN);
    await control.opened();
    control.send({ type: "auth", token: teacher.token });
    control.send({ type: "ping", id: "p1" });
    const pong = await control.next((m) => m.type === "pong" && m.id === "p1");
    expect(Math.abs((pong.serverTime as number) - Date.now())).toBeLessThan(5_000);

    const lobby = await control.next<{ state: LiveState }>(isState("lobby"));
    expect(LiveStateSchema.parse(lobby.state).students.length).toBeGreaterThan(5);
    // Les élèves virtuels arrivent dans les 8 premières secondes.
    await control.next((m) => m.type === "state" && (m.state as LiveState).students.filter((s) => s.presence === "ready").length >= 5, 15_000);

    const screen = new TestSocket("/v1/live/qz-jeudi/screen", STAFF_ORIGIN);
    await screen.opened();
    screen.send({ type: "auth", token: teacher.token });
    await screen.next(isState());
    screen.send({ type: "command", command: "end" });

    control.send({ type: "command", command: "start" });
    await control.next(isState("countdown"));
    const question = await control.next<{ state: LiveState }>(isState("question"), 10_000);
    expect(question.state.question?.choices.some((c) => c.correct)).toBe(true);
    control.send({ type: "command", command: "pause" });
    await control.next(isState("paused"));
    control.send({ type: "command", command: "resume" });
    await control.next(isState("question"));
    // Les élèves virtuels répondent pendant la question ; on corrige dès que quelques réponses sont arrivées.
    await control.next((m) => m.type === "state" && (m.state as LiveState).students.filter((s) => s.answer).length >= 3, 20_000);
    control.send({ type: "command", command: "reveal" });
    await control.next(isState("reveal"));
    control.send({ type: "command", command: "end" });
    const finished = await control.next<{ state: LiveState }>(isState("finished"));
    expect(finished.state.students.some((s) => s.score > 0)).toBe(true);
    // L'écran de projection est en lecture seule : sa commande « end » n'a rien fait plus tôt.
    control.close();
    screen.close();

    // Le service live publie le statut vers classroom de façon asynchrone.
    let status = "";
    for (let i = 0; i < 20 && status !== "done"; i++) {
      status = (await teacher.ok("teacher.quiz", { quizId: "qz-jeudi" })).status;
      if (status !== "done") await sleep(250);
    }
    expect(status).toBe("done");
  });

  it("élève : salle d'attente, questions sans la réponse, correction, classement final", async () => {
    const lea = await studentLogin();
    const socket = new TestSocket("/v1/live/quiz-jeudi", STUDENT_ORIGIN);
    await socket.opened();
    socket.send({ type: "auth", token: lea.token });
    const lobby = await socket.next((m) => m.type === "lobby");
    expect(LiveEventSchema.parse(lobby)).toMatchObject({ type: "lobby", title: "Révisions du jeudi", mode: "solo" });

    let answered = 0;
    for (;;) {
      const event = await socket.next((m) => m.type === "question_start" || m.type === "quiz_end", 40_000);
      if (event.type === "quiz_end") {
        expect(LiveEventSchema.parse(event)).toMatchObject({ type: "quiz_end", total: 5 });
        break;
      }
      const question = (LiveEventSchema.parse(event) as { question: LiveQuestion }).question;
      expect(JSON.stringify(question)).not.toContain("correct");
      const choice = question.choices[0]?.id ?? "";
      socket.send({ type: "answer", questionId: question.id, choiceId: choice });
      socket.send({ type: "answer", questionId: question.id, choiceId: question.choices[1]?.id ?? "" });
      const end = await socket.next((m) => m.type === "question_end" && m.questionId === question.id, 30_000);
      expect(end.myChoiceId).toBe(choice);
      answered++;
    }
    expect(answered).toBe(5);
    socket.close();
  }, 180_000);

  it("quiz d'équipe : salon de l'équipe, propositions, validation par le capitaine", async () => {
    const lea = await studentLogin();
    const socket = new TestSocket("/v1/live/team-intervals", STUDENT_ORIGIN);
    await socket.opened();
    socket.send({ type: "auth", token: lea.token });
    const lobby = await socket.next((m) => m.type === "lobby");
    expect(lobby.mode).toBe("team");
    const start = await socket.next<{ question: LiveQuestion }>((m) => m.type === "question_start", 20_000);
    const team = await socket.next((m) => m.type === "team_state");
    expect(team).toMatchObject({ team: "Les Croches", captain: true, locked: false });
    const choice = start.question.choices[0]?.id ?? "";
    socket.send({ type: "propose", questionId: start.question.id, choiceId: choice });
    await socket.next((m) => m.type === "team_state" && (m.proposals as { choiceId: string; voters: string[] }[]).some((p) => p.choiceId === choice && p.voters.includes("L")));
    socket.send({ type: "react", questionId: start.question.id, text: "<b>texte libre</b>" });
    socket.send({ type: "react", questionId: start.question.id, text: "Bravo !" });
    await socket.next((m) => m.type === "team_state" && (m.reactions as { text: string }[]).some((r) => r.text === "Bravo !"));
    socket.send({ type: "answer", questionId: start.question.id, choiceId: choice });
    await socket.next((m) => m.type === "team_state" && m.locked === true);
    const end = await socket.next((m) => m.type === "question_end", 30_000);
    expect(end.myChoiceId).toBe(choice);
    const reactions = socket.messages.filter((m) => (m as Msg).type === "team_state").flatMap((m) => (m as { reactions: { text: string }[] }).reactions);
    expect(reactions.some((r) => r.text.includes("<b>"))).toBe(false);
    socket.close();
  });

  it("coupe une connexion qui inonde le serveur de messages", async () => {
    const lea = await studentLogin();
    const socket = new TestSocket("/v1/live/quiz-jeudi", STUDENT_ORIGIN);
    await socket.opened();
    socket.send({ type: "auth", token: lea.token });
    await socket.next((m) => m.type === "lobby");
    for (let i = 0; i < 60; i++) socket.send({ type: "ping", id: `flood-${String(i)}` });
    expect((await socket.closedWith()).code).toBe(1008);
  });
});
