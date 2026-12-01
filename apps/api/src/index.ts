import { config } from "./config.js";
import { createApp } from "./app.js";
import { prisma } from "./db.js";
import { logger } from "./lib/logger.js";

const server = createApp().listen(config.PORT, () => {
  logger.info(`AyurCare API listening on :${config.PORT}`);
});

const shutdown = async () => {
  server.close();
  await prisma.$disconnect();
  process.exit(0);
};
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
