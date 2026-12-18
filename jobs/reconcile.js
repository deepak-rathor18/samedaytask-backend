const cron = require("node-cron");
const { validateEnv } = require("../config/env");
const logger = require("../utils/logger");
const {
  reconcileDueTransactions,
  reconcileOnceAtStartup,
} = require("../services/reconciliationService");

let scheduledTask = null;

async function runOnce() {
  try {
    await reconcileDueTransactions();
  } catch (error) {
    logger.error({ err: error }, "Scheduled reconciliation failed");
  }
}

function startReconciliationJob() {
  const env = validateEnv();
  reconcileOnceAtStartup().catch((error) =>
    logger.error({ err: error }, "Startup reconciliation failed")
  );

  scheduledTask = cron.schedule(env.RECONCILE_CRON, runOnce, {
    scheduled: true,
  });
  return scheduledTask;
}

function stopReconciliationJob() {
  if (scheduledTask) {
    scheduledTask.stop();
    scheduledTask = null;
  }
}

module.exports = {
  startReconciliationJob,
  stopReconciliationJob,
  runOnce,
};
