export interface Env {
  ASSETS: Fetcher;
  DB: D1Database;
  CALL_SESSION: DurableObjectNamespace;
  AI: Ai;
  CF_AI_API_TOKEN?: string;
  CF_ACCOUNT_ID?: string;
  TWILIO_ACCOUNT_SID: string;
  TWILIO_API_KEY_SID: string;
  TWILIO_API_KEY_SECRET: string;
  TWILIO_AUTH_TOKEN: string;
  TWILIO_PHONE_NUMBER: string;
  TWILIO_TWIML_APP_SID?: string;
  PUBLIC_BASE_URL: string;
  APP_ORIGIN: string;
  CALLBACK_DEMO_CODE: string;
  CALLER_HMAC_SECRET: string;
  MAX_CALLS_PER_DAY: string;
  MAX_CALLBACKS_PER_DAY: string;
  MAX_CALLS_PER_CALLER_PER_DAY: string;
  MAX_CALLBACKS_PER_PHONE_PER_DAY: string;
  MAX_CALLBACK_REQUESTS_PER_IP_PER_DAY: string;
  MAX_CALL_MINUTES: string;
  ENVIRONMENT: string;
  BUILD_ID?: string;
}

export interface ExecutionContext {
  waitUntil(promise: Promise<unknown>): void;
  passThroughOnException(): void;
}
