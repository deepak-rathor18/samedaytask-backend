const bcrypt = require("bcryptjs");

const input = process.stdin;
if (!input.isTTY || typeof input.setRawMode !== "function") {
  console.error("Run this script in an interactive terminal so the password is not echoed.");
  process.exit(1);
}

let password = "";
let finished = false;
input.setEncoding("utf8");
input.setRawMode(true);
input.resume();
process.stdout.write("Enter demo password (8-72 UTF-8 bytes): ");

function finish(error) {
  if (finished) return;
  finished = true;
  input.setRawMode(false);
  input.pause();
  process.stdout.write("\n");
  if (error) {
    console.error(error);
    process.exitCode = 1;
    return;
  }
  bcrypt.hash(password, 12).then((hash) => {
    console.log(`DEMO_LOGIN_PASSWORD_HASH=${hash}`);
  }).catch(() => {
    console.error("Could not generate the bcrypt hash.");
    process.exitCode = 1;
  });
}

input.on("data", (chunk) => {
  for (const character of chunk) {
    if (character === "\u0003") {
      finish(new Error("Cancelled."));
      return;
    }
    if (character === "\r" || character === "\n") {
      const length = Buffer.byteLength(password, "utf8");
      if (length < 8 || length > 72) {
        finish(new Error("Password must contain 8-72 UTF-8 bytes."));
      } else {
        finish();
      }
      return;
    }
    if (character === "\u007f" || character === "\b") {
      const characters = Array.from(password);
      if (characters.length) {
        characters.pop();
        password = characters.join("");
        process.stdout.write("\b \b");
      }
      continue;
    }
    if (character >= " ") {
      password += character;
      process.stdout.write("*");
    }
  }
});
