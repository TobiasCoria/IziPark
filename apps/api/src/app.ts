import Fastify from "fastify";
import type { HealthResponse } from "@easypark/contracts";

export function buildApp() {
  const app = Fastify({ logger: false });

  app.get(
    "/health",
    async (): Promise<HealthResponse> => ({
      service: "easypark-api",
      status: "ok",
    }),
  );

  return app;
}
