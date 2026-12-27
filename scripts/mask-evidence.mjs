import { readFileSync, writeFileSync } from "node:fs";

const files = process.argv.slice(2);
if (!files.length) {
  console.error("Usage: node scripts/mask-evidence.mjs <file...>");
  process.exit(1);
}

function maskPhone(value) {
  const digits = value.replace(/\D/g, "");
  if (digits.length < 7) return "…";
  return `${value.slice(0, 5)}…${value.slice(-2)}`;
}

for (const file of files) {
  let text = readFileSync(file, "utf8");
  text = text.replace(/(?:\+?1[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}/g, (match) =>
    maskPhone(match),
  );
  writeFileSync(file, text);
  console.log(`masked ${file}`);
}
