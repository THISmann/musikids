import { listen } from "@musikids/service-kit/server";
import { createProgressService, loadProgressConfig } from "./app";

const config = loadProgressConfig();
await listen(await createProgressService(config), config.PORT, config.HOST);
