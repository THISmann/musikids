import { listen } from "@musikids/service-kit/server";
import { createGateway, loadGatewayConfig } from "./app";

const config = loadGatewayConfig();
await listen(await createGateway(config), config.PORT, config.HOST);
