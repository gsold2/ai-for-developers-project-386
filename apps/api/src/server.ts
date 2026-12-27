import { fileURLToPath } from "node:url";
import { buildApp } from "./app.ts";

const isProduction = process.env.NODE_ENV === "production";
const webDistDir = isProduction
  ? fileURLToPath(new URL("../../web/dist", import.meta.url))
  : undefined;
const app = buildApp(webDistDir === undefined ? {} : { webDistDir });
const host = process.env.HOST ?? "127.0.0.1";
const port = Number(process.env.PORT ?? 8080);

let shuttingDown = false;

async function shutdown(signal: NodeJS.Signals): Promise<void> {
  if (shuttingDown) {
    return;
  }
  shuttingDown = true;
  console.log(`Received ${signal}, shutting down`);
  try {
    await app.close();
  } finally {
    process.exit(0);
  }
}

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => {
    void shutdown(signal);
  });
}

try {
  const address = await app.listen({ host, port });
  console.log(`API listening on ${address}`);
} catch (error) {
  console.error(error);
  process.exit(1);
}
