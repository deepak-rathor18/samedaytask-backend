const mongoose = require("mongoose");
const logger = require("../utils/logger");

async function connectDatabase(mongoUri) {
  mongoose.set("strictQuery", true);
  await mongoose.connect(mongoUri);
  logger.info("MongoDB connected");
}

async function disconnectDatabase() {
  await mongoose.disconnect();
  logger.info("MongoDB disconnected");
}

module.exports = { connectDatabase, disconnectDatabase };

