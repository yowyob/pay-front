import { readJsonBody, toBffResponse } from "@/lib/bff-utils";
import { postIwmJson } from "@/lib/iwm-raw-client";

/** Demande l'accord de l'organisation pour un retrait au-delà du plafond. */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ agencyId: string }> },
) {
  const { agencyId } = await params;
  return toBffResponse(
    await postIwmJson(
      request,
      `/api/payments/agencies/${encodeURIComponent(agencyId)}/withdrawal-requests`,
      await readJsonBody<unknown>(request),
    ),
  );
}
