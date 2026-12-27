export interface CallbackFailureDecision {
  status: "scheduled" | "failed";
  scheduled_for?: number;
}

export function callbackFailureDecision(
  attempts: number,
  now = Date.now(),
  retryDelayMs = 60_000,
): CallbackFailureDecision {
  if (attempts < 2) {
    return { status: "scheduled", scheduled_for: now + retryDelayMs };
  }
  return { status: "failed" };
}
