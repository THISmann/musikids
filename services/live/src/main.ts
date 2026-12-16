import { listen } from "@musikids/service-kit/server";
import { createLiveService, loadLiveConfig } from "./app";

const config = loadLiveConfig();
await listen(await createLiveService(config), config.PORT, config.HOST);
