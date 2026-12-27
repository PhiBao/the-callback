import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";

function loadEnv(path) {
  if (!existsSync(path)) return {};
  const env = {};
  for (const rawLine of readFileSync(path, "utf8").split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    env[key] = value;
  }
  return env;
}

const envPath = resolve(process.cwd(), ".env");
const env = { ...loadEnv(envPath), ...process.env };

const apiKeySid = env.TWILIO_API_KEY_SID || env.TWILIO_API_KEY_SID || env.TWILIO_SID;
const apiKeySecret =
  env.TWILIO_API_KEY_SECRET || env.TWILIO_CLIENT_SECRET || env.TWILIO_AUTH_TOKEN;

const missing = [];
if (!apiKeySid) missing.push("TWILIO_API_KEY_SID (or TWILIO_SID)");
if (!env.TWILIO_CLIENT_SECRET && !env.TWILIO_API_KEY_SECRET)
  missing.push("TWILIO_API_KEY_SECRET (or TWILIO_CLIENT_SECRET)");
if (!env.TWILIO_AUTH_TOKEN) missing.push("TWILIO_AUTH_TOKEN");

if (missing.length) {
  console.error("Missing required Twilio variable(s):", missing.join(", "));
  process.exit(1);
}

if (!apiKeySid.startsWith("SK")) {
  console.error("TWILIO_API_KEY_SID does not look like an API Key SID (SK...).");
  process.exit(1);
}

const basic = Buffer.from(`${apiKeySid}:${env.TWILIO_CLIENT_SECRET || apiKeySecret}`).toString(
  "base64",
);
const headers = {
  Authorization: `Basic ${basic}`,
  "User-Agent": "the-callback/0.1",
};

async function getJson(url) {
  const res = await fetch(url, { headers });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`${res.status} ${text.slice(0, 300)}`);
  }
  return res.json();
}

try {
  const accounts = await getJson("https://api.twilio.com/2010-04-01/Accounts.json");
  const account = accounts.accounts?.[0];
  if (!account) throw new Error("No account returned for this API key.");
  const accountSid = env.TWILIO_ACCOUNT_SID || account.sid;
  const detail = await getJson(`https://api.twilio.com/2010-04-01/Accounts/${accountSid}.json`);
  let balance = "unknown";
  try {
    const bal = await getJson(`https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Balance.json`);
    balance = `${bal.balance} ${bal.currency}`;
  } catch {
    // balance is optional for the check
  }
  const numbers = await getJson(
    `https://api.twilio.com/2010-04-01/Accounts/${accountSid}/IncomingPhoneNumbers.json?PageSize=20`,
  );
  const list = numbers.incoming_phone_numbers || [];
  console.log("Twilio credentials OK");
  console.log("account_type:", detail.type || "unknown");
  console.log("account_status:", detail.status || "unknown");
  console.log("balance:", balance);
  console.log("voice_sms_numbers:", list.length);
  for (const n of list.slice(0, 5)) {
    const pn = String(n.phone_number || "");
    const masked = pn.length > 6 ? `${pn.slice(0, 5)}…${pn.slice(-2)}` : "…";
    console.log("number:", masked, "capabilities:", JSON.stringify(n.capabilities || {}));
  }
  console.log("TWILIO_AUTH_TOKEN present:", Boolean(env.TWILIO_AUTH_TOKEN));
  console.log("TWILIO_ACCOUNT_SID present:", Boolean(env.TWILIO_ACCOUNT_SID));
} catch (error) {
  console.error("Twilio check failed:", error instanceof Error ? error.message : String(error));
  process.exit(1);
}
