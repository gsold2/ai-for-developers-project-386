import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { FastifyInstance } from "fastify";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildApp } from "../src/app.ts";

const INDEX_HTML = '<!doctype html><html><body><div id="root"></div></body></html>';

interface ProductionApp {
  app: FastifyInstance;
  baseUrl: string;
  close(): Promise<void>;
}

interface WebFixture {
  baseDir: string;
  webDistDir: string;
}

async function createWebFixture(): Promise<WebFixture> {
  const baseDir = await mkdtemp(join(tmpdir(), "call-calendar-web-"));
  const webDistDir = join(baseDir, "web");
  await mkdir(join(webDistDir, "assets"), { recursive: true });
  await writeFile(join(webDistDir, "index.html"), INDEX_HTML);
  await writeFile(join(webDistDir, "assets", "app.js"), 'console.log("app");');
  await writeFile(join(webDistDir, "assets", "app.css"), "body { color: red; }");
  await writeFile(join(baseDir, "secret.txt"), "top-secret");
  return { baseDir, webDistDir };
}

async function startProductionApp(webDistDir: string): Promise<ProductionApp> {
  const app = buildApp({ webDistDir });
  await app.listen({ host: "127.0.0.1", port: 0 });
  const address = app.server.address();
  if (address === null || typeof address === "string") {
    await app.close();
    throw new Error("Expected the API to listen on a TCP port");
  }
  return {
    app,
    baseUrl: `http://127.0.0.1:${address.port}`,
    close: async () => {
      await app.close();
    },
  };
}

describe("production web serving", () => {
  let fixture: WebFixture;
  let production: ProductionApp;

  beforeAll(async () => {
    fixture = await createWebFixture();
    production = await startProductionApp(fixture.webDistDir);
  });

  afterAll(async () => {
    await production.close();
    await rm(fixture.baseDir, { recursive: true, force: true });
  });

  it("serves the built SPA index at the root", async () => {
    const response = await fetch(`${production.baseUrl}/`);

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toMatch(/^text\/html/);
    expect(await response.text()).toBe(INDEX_HTML);
  });

  it("serves existing static files with their content types", async () => {
    const scriptResponse = await fetch(`${production.baseUrl}/assets/app.js`);
    expect(scriptResponse.status).toBe(200);
    expect(scriptResponse.headers.get("content-type")).toMatch(/^text\/javascript/);
    expect(await scriptResponse.text()).toBe('console.log("app");');

    const styleResponse = await fetch(`${production.baseUrl}/assets/app.css`);
    expect(styleResponse.status).toBe(200);
    expect(styleResponse.headers.get("content-type")).toMatch(/^text\/css/);
    expect(await styleResponse.text()).toBe("body { color: red; }");
  });

  it("returns the SPA for direct client routes and refresh", async () => {
    for (const path of ["/booking/intro-call", "/admin/bookings", "/booking?source=link"]) {
      const response = await fetch(`${production.baseUrl}${path}`);

      expect(response.status).toBe(200);
      expect(response.headers.get("content-type")).toMatch(/^text\/html/);
      expect(await response.text()).toBe(INDEX_HTML);
    }
  });

  it("keeps API routes, health check, and unknown API paths as API responses", async () => {
    const healthResponse = await fetch(`${production.baseUrl}/health`);
    expect(healthResponse.status).toBe(200);
    expect(healthResponse.headers.get("content-type")).toMatch(/^application\/json/);
    expect(await healthResponse.json()).toEqual({ status: "ok" });

    const apiResponse = await fetch(`${production.baseUrl}/api/event-types`);
    expect(apiResponse.status).toBe(200);
    expect(apiResponse.headers.get("content-type")).toMatch(/^application\/json/);
    expect(await apiResponse.json()).toEqual({ items: [] });

    for (const [method, path] of [
      ["GET", "/api/unknown"],
      ["POST", "/api/unknown"],
      ["GET", "/api"],
    ] as const) {
      const response = await fetch(`${production.baseUrl}${path}`, { method });
      expect(response.status).toBe(404);
      expect(response.headers.get("content-type")).toMatch(/^application\/json/);
      expect(await response.text()).not.toContain("<html");
    }
  });

  it("does not serve files outside the built web directory", async () => {
    for (const path of ["/%2e%2e/secret.txt", "/assets/%2e%2e/%2e%2e/secret.txt"]) {
      const response = await fetch(`${production.baseUrl}${path}`);
      const body = await response.text();

      expect(body).not.toContain("top-secret");
      if (response.status === 200) {
        expect(body).toBe(INDEX_HTML);
      }
    }
  });
});
