import { listen } from "@musikids/service-kit/server";
import { createIdentityService } from "./app";
import { loadIdentityConfig } from "./config";

const config = loadIdentityConfig();
await listen(await createIdentityService(config), config.PORT, config.HOST);
