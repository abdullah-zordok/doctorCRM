/**
 * Lets the clinic's server use Cloudflare's free Workers AI allowance.
 * It speaks the same language as OpenAI's chat endpoint, answers only to the
 * holder of the secret, and runs only the models listed here.
 *
 * On the Workers Free plan the daily allowance simply runs out: nothing is billed.
 */
interface Env {
  AI: { run(model: string, input: unknown): Promise<unknown> };
  KEY: string;
}

const MODELS = ["@cf/google/gemma-4-26b-a4b-it", "@cf/qwen/qwen3-30b-a3b-fp8", "@cf/meta/llama-3.3-70b-instruct-fp8-fast"];

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

async function sameSecret(given: string, wanted: string): Promise<boolean> {
  const digest = async (text: string) => new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
  const [a, b] = await Promise.all([digest(given), digest(wanted)]);
  let difference = 0;
  a.forEach((byte, i) => (difference |= byte ^ (b[i] ?? 0)));
  return difference === 0;
}

type Reply = { response?: unknown; choices?: { message?: { content?: unknown } }[] };

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.method !== "POST" || new URL(request.url).pathname !== "/v1/chat/completions") return json({ error: "not found" }, 404);
    const given = request.headers.get("authorization")?.replace(/^Bearer /, "") ?? "";
    if (!env.KEY || !(await sameSecret(given, env.KEY))) return json({ error: "not allowed" }, 401);

    const body = (await request.json().catch(() => null)) as { model?: string; messages?: unknown[]; max_tokens?: number; temperature?: number } | null;
    if (!body || !Array.isArray(body.messages) || !MODELS.includes(body.model ?? "")) return json({ error: "bad request" }, 400);

    try {
      const out = (await env.AI.run(body.model!, {
        messages: body.messages,
        max_tokens: Math.min(Number(body.max_tokens) || 600, 1200),
        temperature: body.temperature ?? 0.2,
        // These models can think out loud first, which would spend the free allowance on hidden text.
        chat_template_kwargs: { enable_thinking: false }
      })) as Reply;
      const text = out.choices?.[0]?.message?.content ?? out.response;
      const content = typeof text === "string" ? text : text ? JSON.stringify(text) : "";
      return json({ choices: [{ message: { role: "assistant", content } }] });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error(message);
      const used = /4006|neurons|daily free allocation|limit/i.test(message);
      return json({ error: used ? "daily allowance used" : "model failed" }, used ? 429 : 502);
    }
  }
};
