import { listen } from "@musikids/service-kit/server";
import { createScoresService, loadScoresConfig } from "./app";

const config = loadScoresConfig();
await listen(await createScoresService(config), config.PORT, config.HOST);
