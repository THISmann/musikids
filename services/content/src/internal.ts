import type { FastifyInstance } from "fastify";
import { AssignResolveSchema, CurriculumStepsSchema, SourcesCheckSchema } from "@musikids/contracts/internal";
import { IdSchema } from "@musikids/contracts/staff/common";
import { CurriculumSchema, WorkshopsSchema } from "@musikids/contracts/student/contracts";
import { guardInternal } from "@musikids/service-kit/auth";
import type { Pool } from "@musikids/service-kit/db";
import { HttpError } from "@musikids/service-kit/errors";
import { readWork, writeWork } from "@musikids/service-kit/uow";
import { z } from "zod";
import { trackingBase } from "./catalog";
import { CONTENT_LOCK, ContentState } from "./state";

const MONTHS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];

function parse<T extends z.ZodType>(schema: T, value: unknown): z.output<T> {
  const result = schema.safeParse(value);
  if (!result.success) throw new HttpError("validation", result.error.issues[0]?.message ?? "Requête invalide");
  return result.data;
}

/** Routes réservées aux autres services (secret partagé), jamais exposées par la passerelle. */
export function registerInternal(app: FastifyInstance, pool: Pool, token: string): void {
  void app.register(
    async (scope) => {
      guardInternal(scope, token);

      scope.post("/roadmaps/info", async (request) => {
        const { ids } = parse(z.object({ ids: z.array(IdSchema).max(200) }), request.body);
        return readWork(pool, async (uow) => {
          const roadmaps = await new ContentState(uow).roadmaps();
          return {
            roadmaps: Object.fromEntries(roadmaps.filter((r) => ids.includes(r.id)).map((r) => [r.id, { name: r.name, steps: r.stepsList.length }])),
          };
        });
      });

      scope.get("/roadmaps/:roadmapId/tracking", async (request) => {
        const { roadmapId } = parse(z.object({ roadmapId: IdSchema }), request.params);
        return readWork(pool, (uow) => trackingBase(new ContentState(uow), roadmapId));
      });

      /** Résout les éléments d'une affectation et note « donnée à… » (catalogue 8.x). */
      scope.post("/assign/resolve", async (request) => {
        const input = parse(AssignResolveSchema, request.body);
        return writeWork(pool, CONTENT_LOCK, async (uow) => {
          const s = new ContentState(uow);
          const [categories, exercises, roadmaps, lastGiven] = await Promise.all([s.categories(), s.exercises(), s.roadmaps(), s.lastGiven(input.teacherId)]);
          const label = `Donnée à ${input.className} · ${MONTHS[new Date().getMonth()] ?? ""}`;
          const names = input.items.map((item) => {
            if (item.type === "category") {
              const c = categories.find((x) => x.id === item.id && x.status === "published");
              if (!c) throw new HttpError("not_found", "Catégorie introuvable");
              const key = `${input.teacherId}:${c.id}`;
              const row = lastGiven.find((r) => r.id === key);
              if (row) row.label = label;
              else lastGiven.push({ id: key, teacherId: input.teacherId, label });
              c.assignments += 1;
              return { name: c.name, sourceId: c.id, type: c.type };
            }
            if (item.type === "exercise") {
              const e = exercises.find((x) => x.id === item.id && x.status === "published");
              if (!e) throw new HttpError("not_found", "Exercice introuvable");
              if (!e.usage.includes(input.className)) e.usage.push(input.className);
              return { name: e.title, sourceId: e.categoryId, type: e.type };
            }
            const step = roadmaps.flatMap((r) => r.stepsList).find((st) => st.courseId === item.id);
            if (!step) throw new HttpError("not_found", "Cours introuvable");
            return { name: `Cours « ${step.title} »`, sourceId: step.id, type: "course" };
          });
          return { names };
        });
      });

      scope.get("/curriculum/steps", async () =>
        readWork(pool, async (uow) => CurriculumStepsSchema.parse({ ids: (await new ContentState(uow).modules()).flatMap((m) => m.steps.map((st) => st.id)) })),
      );

      scope.post("/sources/check", async (request) => {
        const { ids } = parse(SourcesCheckSchema, request.body);
        return readWork(pool, async (uow) => {
          const known = new Set((await new ContentState(uow).categories()).map((c) => c.id));
          return { unknown: ids.filter((id) => !known.has(id)) };
        });
      });
    },
    { prefix: "/internal" },
  );
}

/**
 * Contenus de l'application élève, publics : le mode découverte (sans
 * compte) les lit aussi ; l'application verrouille ce qui n'est pas `free`.
 */
export function registerStudentContent(app: FastifyInstance, pool: Pool): void {
  app.get("/v1/curriculum", async () =>
    readWork(pool, async (uow) => CurriculumSchema.parse({ modules: await new ContentState(uow).modules() })),
  );
  app.get("/v1/workshops", async () => readWork(pool, async (uow) => WorkshopsSchema.parse(await new ContentState(uow).workshops())));
}
