import { SERVER_HOST, SERVER_PORT } from "./config.js";
import { buildServer } from "./server.js";

const app = await buildServer();

try {
  await app.listen({ host: SERVER_HOST, port: SERVER_PORT });
} catch (error) {
  app.log.error(error);
  process.exitCode = 1;
}
