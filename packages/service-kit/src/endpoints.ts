import type { FastifyInstance, FastifyRequest } from "fastify";
import type { z } from "zod";
import { authenticate, type Principal } from "./auth";
import { HttpError } from "./errors";
import type { JwtVerifier } from "./jwt";

/** Même forme que la table `endpoints` des contrats. */
export interface EndpointDef {
  readonly method: "GET" | "POST" | "PATCH" | "DELETE";
  readonly path: string;
  readonly roles: readonly string[];
  readonly input: z.ZodType;
  readonly output: z.ZodType;
}

export type HandlerMap<E extends Record<string, EndpointDef>, K extends keyof E, Ctx> = {
  [P in K]: (input: z.output<E[P]["input"]>, ctx: Ctx) => z.input<E[P]["output"]> | Promise<z.input<E[P]["output"]>>;
};

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Assemble l'entrée d'un point d'accès : corps, chaîne de requête, puis
 * paramètres de chemin (qui l'emportent : le corps ne peut pas viser une
 * autre ressource que l'URL). Le client envoie les champs non textuels de
 * la chaîne de requête en JSON : on les relit si la première lecture échoue.
 */
export function parseInput<T extends z.ZodType>(schema: T, request: FastifyRequest, method: EndpointDef["method"]): z.output<T> {
  if (request.body !== undefined && request.body !== null && !isPlainObject(request.body)) {
    throw new HttpError("validation", "Corps de requête invalide");
  }
  const body = isPlainObject(request.body) ? request.body : {};
  const params = isPlainObject(request.params) ? request.params : {};
  const query = isPlainObject(request.query) ? request.query : {};
  let result = schema.safeParse({ ...body, ...query, ...params });
  if (!result.success && method === "GET" && Object.keys(query).length) {
    const decoded = Object.fromEntries(
      Object.entries(query).map(([key, value]) => {
        if (typeof value !== "string") return [key, value];
        try {
          return [key, JSON.parse(value) as unknown];
        } catch {
          return [key, value];
        }
      }),
    );
    result = schema.safeParse({ ...decoded, ...params });
  }
  if (!result.success) throw new HttpError("validation", result.error.issues[0]?.message ?? "Requête invalide");
  return result.data;
}

/** Valide la réponse avant envoi : un bogue serveur ne fuit pas de champ inattendu. */
export function checkOutput<T extends z.ZodType>(schema: T, value: unknown, request: FastifyRequest, name: string): z.output<T> {
  const result = schema.safeParse(value);
  if (!result.success) {
    request.log.error({ endpoint: name, issues: result.error.issues.slice(0, 5) }, "réponse invalide");
    throw new HttpError("server", "Réponse invalide");
  }
  return result.data;
}

/**
 * Enregistre les routes d'un service à partir de la table des contrats :
 * authentification et rôle, validation de l'entrée, appel du gestionnaire,
 * validation de la sortie.
 */
export function registerEndpoints<E extends Record<string, EndpointDef>, K extends keyof E & string, Ctx>(
  app: FastifyInstance,
  verifier: JwtVerifier,
  table: E,
  handlers: HandlerMap<E, K, Ctx>,
  makeCtx: (principal: Principal, request: FastifyRequest) => Ctx | Promise<Ctx>,
): void {
  registerEndpointsWith(app, verifier, table, handlers, async ({ principal, request }, call) => call(await makeCtx(principal, request)));
}

export interface RunInfo {
  principal: Principal;
  request: FastifyRequest;
  method: EndpointDef["method"];
  name: string;
}

/**
 * Variante où le service fournit l'enveloppe d'exécution : il crée le
 * contexte (transaction, unité de travail…) et appelle `call` dedans.
 */
export type EndpointRunner<Ctx> = (info: RunInfo, call: (ctx: Ctx) => Promise<unknown>) => Promise<unknown>;

export function registerEndpointsWith<E extends Record<string, EndpointDef>, K extends keyof E & string, Ctx>(
  app: FastifyInstance,
  verifier: JwtVerifier,
  table: E,
  handlers: HandlerMap<E, K, Ctx>,
  run: EndpointRunner<Ctx>,
): void {
  for (const name of Object.keys(handlers) as K[]) {
    const def = table[name] as EndpointDef;
    const handler = handlers[name] as (input: unknown, ctx: Ctx) => unknown;
    app.route({
      method: def.method,
      url: def.path,
      handler: async (request, reply) => {
        const principal = authenticate(verifier, request, def.roles);
        const input = parseInput(def.input, request, def.method);
        const output = await run({ principal, request, method: def.method, name }, async (ctx) => checkOutput(def.output, await handler(input, ctx), request, name));
        return reply.send(output);
      },
    });
  }
}
