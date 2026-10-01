import { describe, expect, it } from "vitest";
import type { HealthResponse } from "@easypark/contracts";
import { buildApp } from "../src/app.js";

describe("GET /health", () => {
  it("returns typed service health", async () => {
    const app = buildApp();
    const response = await app.inject({ method: "GET", url: "/health" });
    const body = response.json<HealthResponse>();

    expect(response.statusCode).toBe(200);
    expect(body).toEqual({ service: "easypark-api", status: "ok" });
  });
});
