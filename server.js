const { app, env } = require("./app");
const { connectDatabase, disconnectDatabase } = require("./config/db");
const logger = require("./utils/logger");
const {
  startReconciliationJob,
  stopReconciliationJob,
} = require("./jobs/reconcile");

let httpServer;

async function start() {
  await connectDatabase(env.MONGODB_URI);
  startReconciliationJob();
  httpServer = app.listen(env.PORT, () => {
    logger.info({ port: env.PORT, environment: env.NODE_ENV }, "Server started");
  });
  return httpServer;
}

async function shutdown(signal) {
  logger.info({ signal }, "Graceful shutdown started");
  stopReconciliationJob();
  if (httpServer) {
    await new Promise((resolve, reject) => {
      httpServer.close((error) => (error ? reject(error) : resolve()));
    });
    httpServer = null;
  }
  await disconnectDatabase();
}

if (require.main === module) {
  for (const signal of ["SIGINT", "SIGTERM"]) {
    process.on(signal, async () => {
      try {
        await shutdown(signal);
        process.exit(0);
      } catch (error) {
        logger.fatal({ err: error }, "Graceful shutdown failed");
        process.exit(1);
      }
    });
  }

  start().catch((error) => {
    logger.fatal({ err: error }, "Server failed to start");
    process.exit(1);
  });
}

module.exports = { app, start, shutdown };
