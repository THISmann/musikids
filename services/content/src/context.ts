import type { Principal } from "@musikids/service-kit/auth";
import { journal as enqueueJournal } from "@musikids/service-kit/outbox";
import type { ContentState } from "./state";

/** Contexte d'une requête authentifiée. */
export interface Ctx {
  principal: Principal;
  s: ContentState;
  now: number;
}

/** Journal des modifications de contenu (12.4), écrit dans la transaction en cours. */
export function journal(ctx: Ctx, action: string, target: string): Promise<void> {
  return enqueueJournal(ctx.s.uow.db, ctx.principal, action, target);
}
