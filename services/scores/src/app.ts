import { ScoreIdSchema } from "@musikids/contracts/student/scores";
import { authenticate } from "@musikids/service-kit/auth";
import { commonEnv, loadEnv, readPem } from "@musikids/service-kit/config";
import { HttpError } from "@musikids/service-kit/errors";
import { JwtVerifier } from "@musikids/service-kit/jwt";
import { createService, type ServiceHandle } from "@musikids/service-kit/server";
import { z } from "zod";
import { ScoreLibrary } from "./library";

export type ScoresConfig = ReturnType<typeof loadScoresConfig>;

export function loadScoresConfig(env: NodeJS.ProcessEnv = process.env) {
  return loadEnv(
    {
      ...commonEnv,
      /** Dossier des fichiers MusicXML, monté en lecture seule dans le conteneur. */
      SCORES_DIR: z.string().min(1),
    },
    env,
  );
}

/** Lecture des partitions MusicXML : liste et détail, réservés aux élèves connectés. */
export async function createScoresService(config: ScoresConfig): Promise<ServiceHandle> {
  let library: ScoreLibrary | undefined;
  const app = createService({ name: "scores", logLevel: config.LOG_LEVEL, readiness: async () => library?.check() });
  const scores = (library = new ScoreLibrary(config.SCORES_DIR, app.log));
  const verifier = new JwtVerifier(readPem(config.JWT_PUBLIC_KEY));

  app.get("/v1/scores", async (request) => {
    authenticate(verifier, request, ["student"]);
    return scores.list();
  });

  app.get("/v1/scores/:scoreId", async (request) => {
    authenticate(verifier, request, ["student"]);
    const { scoreId } = z.object({ scoreId: ScoreIdSchema }).parse(request.params);
    const score = await scores.get(scoreId);
    if (!score) throw new HttpError("not_found", "Partition introuvable");
    return score;
  });

  await app.ready();
  return { app, close: () => app.close() };
}
