import type { FastifyReply, FastifyRequest } from "fastify";

export type ExternalProvider = "google_places" | "google_routes" | "gemini";

function isEnabled() {
  return process.env.API_TELEMETRY_ENABLED?.trim() !== "false";
}

export function recordProviderRequest(
  request: FastifyRequest,
  provider: ExternalProvider,
  operation: string,
) {
  if (!isEnabled()) return;
  console.info(
    JSON.stringify({
      event: "izipark_provider_request",
      provider,
      operation,
      route: request.routeOptions.url ?? "unknown",
      at: new Date().toISOString(),
    }),
  );
}

export function recordApiResponse(
  request: FastifyRequest,
  reply: FastifyReply,
) {
  if (!isEnabled()) return;
  const route = request.routeOptions.url;
  if (
    !route ||
    (!route.startsWith("/v1/maps/") && !route.startsWith("/v1/copilot/"))
  ) {
    return;
  }
  console.info(
    JSON.stringify({
      event: "izipark_api_flow",
      flow: route.startsWith("/v1/maps/") ? "maps" : "copilot",
      route,
      outcome: reply.statusCode < 400 ? "success" : "error",
      statusCode: reply.statusCode,
      durationMs: Math.round(reply.elapsedTime),
      at: new Date().toISOString(),
    }),
  );
}

export function recordAvailabilityFreshness(counts: {
  fresh: number;
  stale: number;
  unreported: number;
}) {
  if (!isEnabled()) return;
  console.info(
    JSON.stringify({
      event: "izipark_availability_freshness",
      ...counts,
      at: new Date().toISOString(),
    }),
  );
}
