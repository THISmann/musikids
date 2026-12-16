import { listen } from "@musikids/service-kit/server";
import { createClassroomService } from "./app";
import { loadClassroomConfig } from "./config";

const config = loadClassroomConfig();
await listen(await createClassroomService(config), config.PORT, config.HOST);
