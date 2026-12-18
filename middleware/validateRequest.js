const { z } = require("zod");

function rejectUnsafeKeys(value) {
  if (!value || typeof value !== "object") return;
  for (const key of Object.keys(value)) {
    if (key.startsWith("$") || key.includes(".")) {
      throw new Error("Unsafe request key");
    }
    rejectUnsafeKeys(value[key]);
  }
}

function strictSchema(schema) {
  return (req, res, next) => {
    try {
      rejectUnsafeKeys(req.body);
      const validated = schema
        .strict()
        .transform((value) => {
          const clean = Array.isArray(value) ? [...value] : { ...value };
          const walk = (item) => {
            if (Array.isArray(item)) item.forEach(walk);
            if (!item || typeof item !== "object") return;
            for (const [key, child] of Object.entries(item)) {
              if (typeof child === "string") {
                item[key] = child.replace(/[<>]/g, "").trim();
              } else {
                walk(child);
              }
            }
          };
          walk(clean);
          return clean;
        })
        .parse(req.body);
      req.validatedBody = validated;
      next();
    } catch (error) {
      const details = error.errors || error.issues;
      return res.status(400).json({
        success: false,
        error: {
          code: "VALIDATION_ERROR",
          message: "Please check the submitted details.",
        },
      });
    }
  };
}

module.exports = { strictSchema, rejectUnsafeKeys };

