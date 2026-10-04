import Fastify from "fastify";
import type { HealthResponse } from "@izipark/contracts";

export function buildApp() {
  const app = Fastify({ logger: false });

  app.get("/health", async (): Promise<HealthResponse> => ({
    service: "izipark-api",
    status: "ok",
  }));

  return app;
}
