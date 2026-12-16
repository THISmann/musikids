import { accountHandlers } from "./account";
import { adminHandlers } from "./admin";
import { catalogHandlers } from "./catalog";
import { classHandlers } from "./classes";
import type { Handlers } from "./context";
import { homeworkHandlers } from "./homework";
import { quizHandlers } from "./quiz";

/** Un gestionnaire par point d'accès : le compilateur vérifie qu'il n'en manque aucun. */
export const handlers: Handlers = {
  ...accountHandlers,
  ...classHandlers,
  ...catalogHandlers,
  ...homeworkHandlers,
  ...quizHandlers,
  ...adminHandlers,
};

export type { Ctx } from "./context";
