import type { ApiErrorResponse } from "@izipark/contracts";
import type { FastifyReply } from "fastify";

export function sendApiError(
  reply: FastifyReply,
  requestId: string,
  statusCode: number,
  code: string,
  message: string,
  retryable = false,
) {
  const body: ApiErrorResponse = {
    error: { code, message, retryable, correlationId: requestId },
  };

  return reply.code(statusCode).send(body);
}
