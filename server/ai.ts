import { env } from "./env.js";
import { Problem } from "./http.js";

export type ChatMessage = { role: "system" | "user" | "assistant"; content: string };
export type Ask = (messages: ChatMessage[], maxTokens: number) => Promise<string>;

/** Talks to any OpenAI-compatible chat endpoint. */
const askRemote: Ask = async (messages, maxTokens) => {
  if (!env.aiUrl || !env.aiKey) throw new Problem(503, "ai_off");
  let response: Response;
  try {
    response = await fetch(env.aiUrl, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${env.aiKey}` },
      body: JSON.stringify({ model: env.aiModel, messages, max_tokens: maxTokens, temperature: 0.2 }),
      signal: AbortSignal.timeout(25_000)
    });
  } catch {
    throw new Problem(503, "ai_busy");
  }
  if (response.status === 429) throw new Problem(429, "ai_limit");
  if (!response.ok) {
    console.error("assistant endpoint answered", response.status);
    throw new Problem(503, "ai_busy");
  }
  const body = (await response.json().catch(() => null)) as { choices?: { message?: { content?: unknown } }[] } | null;
  const text = body?.choices?.[0]?.message?.content;
  if (typeof text !== "string" || !text.trim()) throw new Problem(503, "ai_busy");
  return text;
};

let current: Ask = askRemote;
export const ask: Ask = (messages, maxTokens) => current(messages, maxTokens);
export const useAsk = (next: Ask) => {
  current = next;
};
export const aiReady = () => current !== askRemote || Boolean(env.aiUrl && env.aiKey);

/** Models wrap JSON in fences or talk around it; take the outermost object. */
export function readJson(text: string): Record<string, unknown> | null {
  const from = text.indexOf("{");
  const to = text.lastIndexOf("}");
  if (from < 0 || to <= from) return null;
  try {
    const value: unknown = JSON.parse(text.slice(from, to + 1));
    return typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}
