import type { FastifyInstance } from "fastify";
import type {
  AccountMovementsResponse,
  SaveCopilotConversationRequest,
  SaveParkedLocationRequest,
  SavedParkedLocationResponse,
} from "@izipark/contracts";
import { sendApiError } from "../http/apiError.js";
import type {
  authenticateSupabase,
  loadAccountMovements,
  loadLatestParkedLocation,
  saveCopilotConversation,
  saveParkedLocationMovement,
  validateParkedLocationSource,
} from "../app.js";

interface AccountRouteDependencies {
  authenticateSupabase: typeof authenticateSupabase;
  loadAccountMovements: typeof loadAccountMovements;
  loadLatestParkedLocation: typeof loadLatestParkedLocation;
  saveCopilotConversation: typeof saveCopilotConversation;
  saveParkedLocationMovement: typeof saveParkedLocationMovement;
  validateParkedLocationSource: typeof validateParkedLocationSource;
}

export function registerAccountRoutes(
  app: FastifyInstance,
  dependencies: AccountRouteDependencies,
) {
  const {
    authenticateSupabase,
    loadAccountMovements,
    loadLatestParkedLocation,
    saveCopilotConversation,
    saveParkedLocationMovement,
    validateParkedLocationSource,
  } = dependencies;
  app.get(
    "/v1/account/movements",
    async (request, reply): Promise<AccountMovementsResponse | unknown> => {
      const authentication = await authenticateSupabase(
        request.headers.authorization,
      );
      if (!authentication.ok) {
        return sendApiError(
          reply,
          request.id,
          authentication.statusCode,
          authentication.code,
          authentication.message,
          authentication.statusCode === 503,
        );
      }
      const movements = await loadAccountMovements(authentication.value);
      if (!movements) {
        return sendApiError(
          reply,
          request.id,
          503,
          "MOVEMENT_STORAGE_UNAVAILABLE",
          "No pudimos consultar Movimientos. Revisá que esté aplicada la migración.",
          true,
        );
      }
      return { movements };
    },
  );

  app.get(
    "/v1/copilot/parked-location",
    async (request, reply): Promise<SavedParkedLocationResponse | unknown> => {
      const authentication = await authenticateSupabase(
        request.headers.authorization,
      );
      if (!authentication.ok) {
        return sendApiError(
          reply,
          request.id,
          authentication.statusCode,
          authentication.code,
          authentication.message,
          authentication.statusCode === 503,
        );
      }
      const location = await loadLatestParkedLocation(authentication.value);
      if (location === undefined) {
        return sendApiError(
          reply,
          request.id,
          503,
          "PARKED_LOCATION_UNAVAILABLE",
          "No pudimos consultar la última ubicación guardada del auto.",
          true,
        );
      }
      return { location };
    },
  );

  app.post<{
    Body: SaveParkedLocationRequest;
  }>(
    "/v1/copilot/parked-location",
    {
      schema: {
        body: {
          type: "object",
          required: [
            "spaceId",
            "title",
            "address",
            "destinationId",
            "parkingKind",
            "source",
          ],
          additionalProperties: false,
          properties: {
            spaceId: { type: "string", minLength: 1, maxLength: 160 },
            title: { type: "string", minLength: 1, maxLength: 160 },
            address: { type: "string", minLength: 1, maxLength: 240 },
            destinationId: { type: "string", minLength: 1, maxLength: 100 },
            parkingKind: {
              type: "string",
              enum: [
                "private_space",
                "traditional_parking",
                "street_recommendation",
              ],
            },
            source: {
              type: "string",
              enum: ["openstreetmap", "approved_catalog"],
            },
            osmElement: {
              type: "object",
              required: ["type", "id"],
              additionalProperties: false,
              properties: {
                type: { type: "string", enum: ["node", "way"] },
                id: { type: "string", pattern: "^[0-9]{1,20}$" },
              },
            },
          },
        },
      },
    },
    async (request, reply): Promise<SavedParkedLocationResponse | unknown> => {
      const authentication = await authenticateSupabase(
        request.headers.authorization,
      );
      if (!authentication.ok) {
        return sendApiError(
          reply,
          request.id,
          authentication.statusCode,
          authentication.code,
          authentication.message,
          authentication.statusCode === 503,
        );
      }
      const sourceValid = await validateParkedLocationSource(request.body);
      if (sourceValid === undefined) {
        return sendApiError(
          reply,
          request.id,
          503,
          "PARKED_LOCATION_UNAVAILABLE",
          "No pudimos verificar la fuente del lugar.",
          true,
        );
      }
      if (!sourceValid) {
        return sendApiError(
          reply,
          request.id,
          422,
          "INFORMATIONAL_PLACE_REQUIRED",
          "Solo podés guardar lugares informativos verificados; las cocheras reservables no se guardan con esta opción.",
        );
      }
      const location = await saveParkedLocationMovement(
        authentication.value,
        request.body,
      );
      if (!location) {
        return sendApiError(
          reply,
          request.id,
          503,
          "PARKED_LOCATION_UNAVAILABLE",
          "No pudimos guardar la ubicación en Movimientos.",
          true,
        );
      }
      return reply.code(201).send({ location });
    },
  );

  app.post<{
    Body: SaveCopilotConversationRequest;
  }>(
    "/v1/copilot/conversations",
    {
      schema: {
        body: {
          type: "object",
          required: ["conversationId", "title", "messages"],
          additionalProperties: false,
          properties: {
            conversationId: { type: "string", minLength: 1, maxLength: 100 },
            title: { type: "string", minLength: 1, maxLength: 300 },
            messages: {
              type: "array",
              minItems: 1,
              maxItems: 100,
              items: {
                type: "object",
                required: ["role", "content", "createdAt"],
                additionalProperties: false,
                properties: {
                  role: { type: "string", enum: ["user", "assistant"] },
                  content: { type: "string", maxLength: 8000 },
                  createdAt: { type: "string", format: "date-time" },
                  optionIds: {
                    type: "array",
                    maxItems: 30,
                    items: { type: "string", minLength: 1, maxLength: 160 },
                  },
                  hostTask: {
                    type: "object",
                    additionalProperties: false,
                    required: ["label", "route"],
                    properties: {
                      label: { type: "string", minLength: 1, maxLength: 100 },
                      route: {
                        type: "string",
                        enum: ["HostHome", "HostSetup", "HostPayouts"],
                      },
                    },
                  },
                },
              },
            },
            context: {
              type: "object",
              additionalProperties: false,
              properties: {
                destinationId: { type: "string", minLength: 1, maxLength: 100 },
                optionIds: {
                  type: "array",
                  maxItems: 30,
                  items: { type: "string", minLength: 1, maxLength: 160 },
                },
                hostMode: { type: "boolean" },
              },
            },
          },
        },
      },
    },
    async (request, reply) => {
      const authentication = await authenticateSupabase(
        request.headers.authorization,
      );
      if (!authentication.ok) {
        return sendApiError(
          reply,
          request.id,
          authentication.statusCode,
          authentication.code,
          authentication.message,
          authentication.statusCode === 503,
        );
      }
      const saved = await saveCopilotConversation(
        authentication.value,
        request.body,
      );
      if (!saved) {
        return sendApiError(
          reply,
          request.id,
          503,
          "MOVEMENT_STORAGE_UNAVAILABLE",
          "No pudimos guardar la conversación en Movimientos.",
          true,
        );
      }
      return reply.code(204).send();
    },
  );
}
