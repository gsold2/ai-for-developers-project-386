import { healthCheck } from "@call-calendar/sdk";
import { describe, expect, it } from "vitest";
import { buildApp } from "../src/app.ts";

describe("GET /health", () => {
  it("returns ok and matches the generated SDK contract", async () => {
    const app = buildApp();
    expect(app.server.listening).toBe(false);

    try {
      await app.listen({ host: "127.0.0.1", port: 0 });

      const address = app.server.address();
      if (address === null || typeof address === "string") {
        throw new Error("Expected the API to listen on a TCP port");
      }

      const baseUrl = `http://127.0.0.1:${address.port}`;
      const response = await fetch(`${baseUrl}/health`);

      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ status: "ok" });

      const sdkResponse = await healthCheck({ baseUrl });

      expect(sdkResponse.error).toBeUndefined();
      expect(sdkResponse.response?.status).toBe(200);
      expect(sdkResponse.data).toEqual({ status: "ok" });
    } finally {
      await app.close();
    }

    expect(app.server.listening).toBe(false);
  });
});
