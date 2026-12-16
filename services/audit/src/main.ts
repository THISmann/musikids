import { listen } from "@musikids/service-kit/server";
import { createAuditService, loadAuditConfig } from "./app";

const config = loadAuditConfig();
await listen(await createAuditService(config), config.PORT, config.HOST);
