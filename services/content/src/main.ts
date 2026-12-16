import { listen } from "@musikids/service-kit/server";
import { createContentService } from "./app";
import { loadContentConfig } from "./config";

const config = loadContentConfig();
await listen(await createContentService(config), config.PORT, config.HOST);
