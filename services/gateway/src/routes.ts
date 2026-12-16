import { endpoints, type EndpointName, type Method } from "@musikids/contracts/staff/endpoints";

/**
 * Table de routage de la passerelle. Elle est déduite de la table des
 * points d'accès partagée (API adultes), complétée des routes de
 * l'application élève et de l'authentification. Tout ce qui n'y figure pas
 * répond 404 sans atteindre un service (les routes `/internal/*` en
 * particulier ne sont jamais joignables de l'extérieur).
 */

export type Upstream = "identity" | "content" | "classroom" | "progress" | "audit" | "scores";

/** Service propriétaire de chaque point d'accès de l'API adultes. */
export function ownerOf(name: EndpointName): Upstream {
  if (name.startsWith("me.") || name === "admin.teachers" || name.startsWith("admin.teacher.")) return "identity";
  if (name.startsWith("admin.moderation") || name === "admin.stats" || name === "admin.journal") return "audit";
  if (name.startsWith("admin.") || name.startsWith("catalog.") || name === "teacher.quiz.sources") return "content";
  return "classroom";
}

interface Rule {
  methods: readonly string[];
  pattern: RegExp;
  upstream: Upstream;
}

const SEGMENT = "[A-Za-z0-9_-]{1,80}";

function compile(path: string): RegExp {
  const body = path
    .split("/")
    .map((part) => (part.startsWith(":") ? SEGMENT : part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")))
    .join("/");
  return new RegExp(`^${body}$`);
}

const EXTRA: { methods: Method[]; path: string; upstream: Upstream }[] = [
  { methods: ["POST"], path: "/v1/auth/staff", upstream: "identity" },
  { methods: ["POST"], path: "/v1/auth/staff/2fa", upstream: "identity" },
  { methods: ["POST"], path: "/v1/auth/password-reset", upstream: "identity" },
  { methods: ["POST"], path: "/v1/auth/student", upstream: "identity" },
  { methods: ["POST"], path: "/v1/auth/parent-help", upstream: "identity" },
  { methods: ["POST"], path: "/v1/auth/refresh", upstream: "identity" },
  { methods: ["POST"], path: "/v1/auth/logout", upstream: "identity" },
  { methods: ["GET"], path: "/v1/students/lookup", upstream: "identity" },
  { methods: ["POST"], path: "/v1/students", upstream: "identity" },
  { methods: ["PATCH"], path: "/v1/me", upstream: "identity" },
  { methods: ["GET"], path: "/v1/me/progress", upstream: "progress" },
  { methods: ["POST"], path: "/v1/me/progress/:stepId", upstream: "progress" },
  { methods: ["GET"], path: "/v1/me/classes", upstream: "classroom" },
  { methods: ["GET"], path: "/v1/me/notifications", upstream: "classroom" },
  { methods: ["POST"], path: "/v1/me/homework/:homeworkId/submission", upstream: "classroom" },
  { methods: ["GET"], path: "/v1/curriculum", upstream: "content" },
  { methods: ["GET"], path: "/v1/workshops", upstream: "content" },
  { methods: ["GET", "POST"], path: "/v1/teacher/orchestra", upstream: "classroom" },
  { methods: ["DELETE"], path: "/v1/teacher/orchestra/:scoreId", upstream: "classroom" },
  { methods: ["PATCH"], path: "/v1/teacher/orchestra/:scoreId/assignments", upstream: "classroom" },
  { methods: ["POST"], path: "/v1/teacher/orchestra/:scoreId/parts", upstream: "classroom" },
  { methods: ["GET"], path: "/v1/teacher/orchestra/:scoreId/takes/:takeId/audio", upstream: "classroom" },
  { methods: ["GET"], path: "/v1/me/orchestra", upstream: "classroom" },
  { methods: ["GET"], path: "/v1/me/orchestra/:scoreId", upstream: "classroom" },
  { methods: ["POST"], path: "/v1/me/orchestra/:scoreId/takes", upstream: "classroom" },
  { methods: ["GET"], path: "/v1/me/orchestra/:scoreId/takes/:takeId/audio", upstream: "classroom" },
  { methods: ["GET"], path: "/v1/me/points", upstream: "progress" },
  { methods: ["GET"], path: "/v1/me/daily", upstream: "progress" },
  { methods: ["POST"], path: "/v1/me/activity", upstream: "progress" },
  { methods: ["GET"], path: "/v1/teacher/practice", upstream: "classroom" },
  { methods: ["GET"], path: "/v1/arrangements", upstream: "classroom" },
  { methods: ["GET"], path: "/v1/arrangements/:id/files/:fileId", upstream: "classroom" },
  { methods: ["GET"], path: "/v1/arrangements/:id/zip", upstream: "classroom" },
  { methods: ["GET"], path: "/v1/arrangements/:id/zip/:part", upstream: "classroom" },
  { methods: ["POST"], path: "/v1/teacher/arrangements", upstream: "classroom" },
  { methods: ["DELETE"], path: "/v1/teacher/arrangements/:id", upstream: "classroom" },
  { methods: ["POST"], path: "/v1/teacher/arrangements/:id/files", upstream: "classroom" },
  { methods: ["DELETE"], path: "/v1/teacher/arrangements/:id/files/:fileId", upstream: "classroom" },
  { methods: ["GET"], path: "/v1/scores", upstream: "scores" },
  { methods: ["GET"], path: "/v1/scores/:scoreId", upstream: "scores" },
];

const RULES: Rule[] = [
  ...EXTRA.map((r) => ({ methods: r.methods, pattern: compile(r.path), upstream: r.upstream })),
  ...(Object.keys(endpoints) as EndpointName[]).map((name) => ({ methods: [endpoints[name].method], pattern: compile(endpoints[name].path), upstream: ownerOf(name) })),
];

/** Seules routes acceptant un envoi `multipart/form-data` (enregistrements audio, partition d'orchestre). */
export const UPLOAD_PATHS: readonly RegExp[] = [
  compile("/v1/me/homework/:homeworkId/submission"),
  compile("/v1/me/orchestra/:scoreId/takes"),
  compile("/v1/teacher/orchestra"),
  compile("/v1/teacher/orchestra/:scoreId/parts"),
  compile("/v1/teacher/arrangements/:id/files"),
];

export const LIVE_PATH = /^\/v1\/live\/[a-z0-9-]{1,60}(\/control|\/screen)?$/;

export function resolveUpstream(method: string, path: string): Upstream | null {
  const rule = RULES.find((r) => r.methods.includes(method) && r.pattern.test(path));
  return rule?.upstream ?? null;
}

/** Le chemin existe, mais pas pour cette méthode (405 plutôt que 404). */
export function pathKnown(path: string): boolean {
  return RULES.some((r) => r.pattern.test(path));
}
