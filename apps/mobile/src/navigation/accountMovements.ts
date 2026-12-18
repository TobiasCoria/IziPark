import type { AccountMovementsResponse } from "@izipark/contracts";

const apiUrl = process.env.EXPO_PUBLIC_IZIPARK_API_URL?.trim().replace(
  /\/$/,
  "",
);

export async function loadAccountMovements(
  accessToken: string,
): Promise<AccountMovementsResponse> {
  if (!apiUrl) throw new Error("La API local no está configurada para esta app.");
  const response = await fetch(`${apiUrl}/v1/account/movements`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const body = (await response.json()) as
    | AccountMovementsResponse
    | { error?: { message?: string } };
  if (!response.ok || !("movements" in body)) {
    throw new Error(
      ("error" in body ? body.error?.message : undefined) ??
        "No pudimos cargar tus movimientos.",
    );
  }
  return body;
}
