import type { FastifyInstance } from "fastify";
import type {
  CopilotParkingCatalogItem,
  CopilotParkingCatalogResponse,
  ParkingRatingSummaryResponse,
  ParkingReviewItem,
} from "@izipark/contracts";
import { isAvailabilityReportFresh } from "@izipark/contracts";
import { sendApiError } from "../http/apiError.js";
import { recordAvailabilityFreshness } from "../platform/telemetry.js";
import { getSupabaseRestConfig } from "../repositories/supabaseRest.js";
import type { redactSensitiveText } from "../app.js";

interface StoredReview {
  userId: string;
  review: ParkingReviewItem;
}

interface CatalogRouteDependencies {
  redactSensitiveText: typeof redactSensitiveText;
  reviewsBySpace: Map<string, StoredReview[]>;
}

export function registerCatalogRoutes(
  app: FastifyInstance,
  dependencies: CatalogRouteDependencies,
) {
  const { redactSensitiveText, reviewsBySpace } = dependencies;
  app.get(
    "/v1/copilot/parking-catalog",
    async (
      request,
      reply,
    ): Promise<CopilotParkingCatalogResponse | unknown> => {
      const config = getSupabaseRestConfig();
      if (!config) {
        return sendApiError(
          reply,
          request.id,
          503,
          "COPILOT_CATALOG_UNAVAILABLE",
          "El catálogo persistente de garages todavía no está configurado.",
          true,
        );
      }
      try {
        const url = new URL(`${config.baseUrl}/copilot_parking_catalog`);
        url.searchParams.set(
          "select",
          "id,garage_name,address,locality,reference_destination_id,destination_distance_meters,garage_type,covered,max_vehicle_length_cm,max_vehicle_width_cm,max_vehicle_height_cm,capacity,schedule,hourly_rate_ars,weekly_rate_ars,access_rules,restrictions,description,listing_mode,source,publication_verification,availability_status,pricing_verification,updated_at,latitude,longitude,available_spaces,availability_updated_at",
        );
        url.searchParams.set("order", "updated_at.desc");
        url.searchParams.set("limit", "500");
        const response = await fetch(url, {
          headers: { apikey: config.publishableKey },
        });
        if (!response.ok) throw new Error("Catalog query failed");
        const rows = (await response.json()) as Array<{
          id: string;
          garage_name: string;
          address: string;
          locality: string;
          reference_destination_id: string;
          destination_distance_meters: number;
          garage_type: "private" | "traditional";
          covered: "covered" | "open";
          max_vehicle_length_cm: number | null;
          max_vehicle_width_cm: number | null;
          max_vehicle_height_cm: number | null;
          capacity: number;
          schedule: string;
          hourly_rate_ars: number | null;
          weekly_rate_ars: number | null;
          access_rules: string;
          restrictions: string;
          description: string;
          listing_mode: "reservable" | "informational";
          source: "host_submission";
          publication_verification: "approved_for_publication";
          availability_status: "unverified" | "host_reported";
          pricing_verification: "host_reported";
          updated_at: string;
          latitude: number | null;
          longitude: number | null;
          available_spaces: number | null;
          availability_updated_at: string | null;
        }>;
        recordAvailabilityFreshness({
          fresh: rows.filter((row) =>
            isAvailabilityReportFresh(
              row.availability_status,
              row.availability_updated_at,
            ),
          ).length,
          stale: rows.filter(
            (row) =>
              row.availability_status === "host_reported" &&
              !isAvailabilityReportFresh(
                row.availability_status,
                row.availability_updated_at,
              ),
          ).length,
          unreported: rows.filter(
            (row) => row.availability_status !== "host_reported",
          ).length,
        });
        const results: CopilotParkingCatalogItem[] = rows.map((row) => {
          const reportIsFresh = isAvailabilityReportFresh(
            row.availability_status,
            row.availability_updated_at,
          );
          return {
            id: row.id,
            name: redactSensitiveText(row.garage_name),
            address: redactSensitiveText(row.address),
            locality: redactSensitiveText(row.locality),
            referenceDestinationId: row.reference_destination_id,
            destinationDistanceMeters: row.destination_distance_meters,
            garageType: row.garage_type,
            covered: row.covered,
            maxVehicleLengthCm: row.max_vehicle_length_cm,
            maxVehicleWidthCm: row.max_vehicle_width_cm,
            maxVehicleHeightCm: row.max_vehicle_height_cm,
            dimensionsSource:
              row.max_vehicle_length_cm !== null ||
              row.max_vehicle_width_cm !== null ||
              row.max_vehicle_height_cm !== null
                ? "host_reported"
                : "unverified",
            capacity: row.capacity,
            schedule: redactSensitiveText(row.schedule),
            hourlyRateArs: row.hourly_rate_ars,
            weeklyRateArs: row.weekly_rate_ars,
            accessRules: redactSensitiveText(row.access_rules),
            restrictions: redactSensitiveText(row.restrictions),
            description: redactSensitiveText(row.description),
            listingMode: row.listing_mode,
            source: row.source,
            publicationVerification: row.publication_verification,
            availabilityStatus: reportIsFresh ? "host_reported" : "unverified",
            pricingVerification: row.pricing_verification,
            updatedAt: row.updated_at,
            location:
              typeof row.latitude === "number" &&
              typeof row.longitude === "number"
                ? { latitude: row.latitude, longitude: row.longitude }
                : null,
            availableSpaces: reportIsFresh ? row.available_spaces : null,
            availabilityUpdatedAt: row.availability_updated_at,
          };
        });
        return {
          source: "supabase_copilot_parking_catalog",
          retrievedAt: new Date().toISOString(),
          results,
        };
      } catch {
        return sendApiError(
          reply,
          request.id,
          503,
          "COPILOT_CATALOG_UNAVAILABLE",
          "No pudimos consultar el catálogo de garages.",
          true,
        );
      }
    },
  );

  app.get<{ Params: { spaceId: string } }>(
    "/v1/parking-spaces/:spaceId/ratings",
    async (request): Promise<ParkingRatingSummaryResponse> => {
      const reviews = (reviewsBySpace.get(request.params.spaceId) ?? [])
        .map(({ review }) => review)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      const count = reviews.length;
      const average = count
        ? Math.round(
            (reviews.reduce((sum, review) => sum + review.stars, 0) / count) *
              10,
          ) / 10
        : null;
      return {
        spaceId: request.params.spaceId,
        average,
        count,
        reviews: reviews.slice(0, 20),
      };
    },
  );
}
