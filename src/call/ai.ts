import type { Env } from "../env";
import type { AiRunner } from "./conversation";

export function createAiRunner(env: Env): AiRunner {
  return {
    async run(model: string, input: unknown): Promise<unknown> {
      const binding = env.AI as unknown as
        | { run?: (model: string, input: unknown) => Promise<unknown> }
        | undefined;

      if (binding?.run) {
        try {
          return await binding.run(model, input);
        } catch (error) {
          if (!env.CF_AI_API_TOKEN || !env.CF_ACCOUNT_ID) throw error;
        }
      }

      if (!env.CF_AI_API_TOKEN || !env.CF_ACCOUNT_ID) {
        throw new Error("Workers AI binding and local fallback are unavailable");
      }

      const response = await fetch(
        `https://api.cloudflare.com/client/v4/accounts/${env.CF_ACCOUNT_ID}/ai/run/${model}`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${env.CF_AI_API_TOKEN}`,
            "Content-Type": "application/json",
            "User-Agent": "the-callback/0.1",
          },
          body: JSON.stringify(input),
        },
      );
      if (!response.ok) {
        throw new Error(`Workers AI REST failed: ${response.status}`);
      }
      const payload = (await response.json()) as { result?: unknown };
      return payload.result ?? payload;
    },
  };
}
