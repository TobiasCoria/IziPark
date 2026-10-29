import type {
  CompleteDemoStayResponse,
  CreateParkingReviewRequest,
  ParkingRatingSummaryResponse,
  ParkingReviewItem,
} from "@izipark/contracts";

const apiUrl = process.env.EXPO_PUBLIC_IZIPARK_API_URL?.trim().replace(
  /\/$/,
  "",
);

export async function loadParkingRatingSummary(
  spaceId: string,
): Promise<ParkingRatingSummaryResponse | null> {
  if (!apiUrl) return null;
  try {
    const response = await fetch(
      `${apiUrl}/v1/parking-spaces/${encodeURIComponent(spaceId)}/ratings`,
    );
    if (!response.ok) return null;
    return (await response.json()) as ParkingRatingSummaryResponse;
  } catch {
    return null;
  }
}

export async function completeDemoStay(
  bookingId: string,
  accessToken: string,
): Promise<CompleteDemoStayResponse> {
  const response = await fetch(
    `${requireApiUrl()}/v1/demo-bookings/${encodeURIComponent(bookingId)}/complete`,
    { method: "POST", headers: { Authorization: `Bearer ${accessToken}` } },
  );
  const body = (await response.json()) as
    CompleteDemoStayResponse | { error?: { message?: string } };
  if (!response.ok || !("bookingId" in body)) {
    throw new Error(
      ("error" in body ? body.error?.message : undefined) ??
        "No pudimos finalizar la estadía.",
    );
  }
  return body;
}

export async function submitDemoStayReview(
  bookingId: string,
  accessToken: string,
  review: CreateParkingReviewRequest,
): Promise<ParkingReviewItem> {
  const response = await fetch(
    `${requireApiUrl()}/v1/demo-bookings/${encodeURIComponent(bookingId)}/review`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(review),
    },
  );
  const body = (await response.json()) as
    ParkingReviewItem | { error?: { message?: string } };
  if (!response.ok || !("reviewId" in body)) {
    throw new Error(
      ("error" in body ? body.error?.message : undefined) ??
        "No pudimos guardar tu opinión.",
    );
  }
  return body;
}

function requireApiUrl(): string {
  if (!apiUrl)
    throw new Error("La API local no está configurada para esta app.");
  return apiUrl;
}
