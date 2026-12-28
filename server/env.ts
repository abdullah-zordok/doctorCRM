/** Every setting the server reads. Nothing has a guessable default. */
const read = (name: string) => process.env[name]?.trim() || null;

export const env = {
  /** Neon's Vercel integration names it DATABASE_URL. */
  databaseUrl: read("DATABASE_URL"),
  isVercel: read("VERCEL") !== null,
  /** Any OpenAI-compatible chat endpoint. The free one lives in /ai-worker. */
  aiUrl: read("AI_URL"),
  aiKey: read("AI_KEY"),
  aiModel: read("AI_MODEL") ?? "@cf/google/gemma-4-26b-a4b-it"
};
