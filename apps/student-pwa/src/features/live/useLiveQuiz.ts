import { useEffect, useRef, useState } from "react";
import { estimateClockOffset, type PingSample } from "@musikids/music-core/live/clockSync";
import { api, type LiveChannel } from "../../services/api";
import type { LiveEvent, LiveQuestion } from "../../services/api/contracts";

type Lobby = Extract<LiveEvent, { type: "lobby" }>;
type TeamState = Extract<LiveEvent, { type: "team_state" }>;
type QuestionEnd = Extract<LiveEvent, { type: "question_end" }>;
type QuizEnd = Extract<LiveEvent, { type: "quiz_end" }>;

export interface LiveState {
  offsetMs: number | null;
  lobby: Lobby | null;
  question: LiveQuestion | null;
  answered: { answered: number; total: number } | null;
  team: TeamState | null;
  reveal: QuestionEnd | null;
  end: QuizEnd | null;
}

const PINGS = 5;

/**
 * Connexion au quiz en direct : synchronisation d'horloge (plusieurs
 * pings, on garde le plus rapide), puis état construit à partir des
 * événements du serveur, déjà validés par le client d'API.
 */
export function useLiveQuiz(quizId: string) {
  const channel = useRef<LiveChannel | null>(null);
  const [state, setState] = useState<LiveState>({
    offsetMs: null,
    lobby: null,
    question: null,
    answered: null,
    team: null,
    reveal: null,
    end: null,
  });

  useEffect(() => {
    const ch = api.openLiveQuiz(quizId);
    channel.current = ch;
    const life = { alive: true };

    const off = ch.onEvent((event) => {
      setState((s) => {
        switch (event.type) {
          case "lobby":
            return { ...s, lobby: event };
          case "question_start":
            return { ...s, question: event.question, answered: null, team: null, reveal: null };
          case "answers_count":
            return event.questionId === s.question?.id ? { ...s, answered: { answered: event.answered, total: event.total } } : s;
          case "team_state":
            return event.questionId === s.question?.id ? { ...s, team: event } : s;
          case "question_end":
            return event.questionId === s.question?.id ? { ...s, reveal: event } : s;
          case "quiz_end":
            return { ...s, end: event };
        }
      });
    });

    void (async () => {
      const samples: PingSample[] = [];
      for (let i = 0; i < PINGS && life.alive; i++) {
        try {
          const t0 = Date.now();
          const serverTime = await ch.ping();
          samples.push({ t0, serverTime, t1: Date.now() });
        } catch {
          // Un ping perdu n'empêche pas la synchronisation.
        }
      }
      if (life.alive) setState((s) => ({ ...s, offsetMs: samples.length ? estimateClockOffset(samples).offsetMs : 0 }));
    })();

    return () => {
      life.alive = false;
      off();
      ch.close();
      channel.current = null;
    };
  }, [quizId]);

  return { state, channel };
}
