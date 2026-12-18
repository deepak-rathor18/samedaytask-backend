const { defaultFieldSchema } = require("../config/billerFields");
const { getBillers } = require("../services/bbpsService");
const { success } = require("../utils/apiResponse");

let cachedBillers = null;
let cacheExpiresAt = 0;

async function ensureCachedBillers() {
  const now = Date.now();
  if (!cachedBillers || now >= cacheExpiresAt) {
    const billers = await getBillers();
    cachedBillers = billers
      .filter((biller) => biller && biller.product_code && biller.product_name)
      .map((biller) => ({
        productCode: String(biller.product_code),
        productName: String(biller.product_name),
      }));
    cacheExpiresAt = now + 10 * 60 * 1000;
  }
  return cachedBillers;
}

async function listBillers(req, res, next) {
  try {
    await ensureCachedBillers();

    success(res, {
      billers: cachedBillers,
      fieldSchema: defaultFieldSchema,
    });
  } catch (error) {
    next(error);
  }
}

function getCachedBillerByProductCode(productCode) {
  if (!cachedBillers) return null;
  return cachedBillers.find((biller) => biller.productCode === String(productCode)) || null;
}

module.exports = { listBillers, getCachedBillerByProductCode, ensureCachedBillers };

