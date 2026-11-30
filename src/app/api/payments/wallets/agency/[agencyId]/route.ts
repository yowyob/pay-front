import { toBffResponse } from "@/lib/bff-utils";
import { postIwmJson } from "@/lib/iwm-raw-client";

/** Ouvre la caisse d'une agence ; réservé par le kernel au propriétaire et à l'administrateur. */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ agencyId: string }> },
) {
  const { agencyId } = await params;
  return toBffResponse(
    await postIwmJson(request, `/api/payments/wallets/agency/${encodeURIComponent(agencyId)}`, {}),
  );
}
