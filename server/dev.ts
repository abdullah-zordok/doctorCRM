import { serve } from "@hono/node-server";
import { app } from "./app.js";

const port = Number(process.env.API_PORT ?? 4010);
serve({ fetch: app.fetch, port, hostname: "127.0.0.1" }, () => console.log(`API on http://127.0.0.1:${port}`));
