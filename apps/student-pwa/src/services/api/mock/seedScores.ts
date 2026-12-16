import { ScoreSchema, ScoreSummarySchema, type ScoreDocument, type ScoreSummary } from "@musikids/contracts/student/scores";
import { parseMusicXml } from "@musikids/music-core/notation/musicxml";
import { summarizeScore } from "@musikids/music-core/notation/score";

/** Mêmes fichiers que le service `scores`, chargés seulement par le serveur simulé. */
const load = () => import.meta.glob<string>("../../../../../../content/scores/canons/*.musicxml", { query: "?raw", import: "default" });

let cache: Promise<ScoreDocument[]> | null = null;

function loadAll(): Promise<ScoreDocument[]> {
  cache ??= Promise.all(
    Object.entries(load()).map(async ([path, read]) => {
      const id = path.replace(/^.*\/|\.musicxml$/g, "");
      return ScoreSchema.parse({ id, ...parseMusicXml(await read()) });
    }),
  );
  return cache;
}

export async function seedScoreList(): Promise<ScoreSummary[]> {
  return (await loadAll()).map((s) => ScoreSummarySchema.parse(summarizeScore(s.id, s))).sort((a, b) => Number(a.number) - Number(b.number));
}

export async function seedScore(id: string): Promise<ScoreDocument | undefined> {
  return (await loadAll()).find((s) => s.id === id);
}
