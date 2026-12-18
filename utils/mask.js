function maskCard(lastFour) {
  const digits = String(lastFour).replace(/\D/g, "").slice(-4);
  return `•••• ${digits}`;
}

function maskMobile(mobile) {
  const digits = String(mobile).replace(/\D/g, "");
  if (digits.length < 10) return "••••••••••";
  return `${digits.slice(0, 2)}••••${digits.slice(-4)}`;
}

function parseMoney(value) {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value !== "string") return null;
  const parsed = Number(value.trim());
  return Number.isFinite(parsed) ? parsed : null;
}

module.exports = { maskCard, maskMobile, parseMoney };
