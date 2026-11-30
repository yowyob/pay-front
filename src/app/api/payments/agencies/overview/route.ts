import { toBffResponse } from "@/lib/bff-utils";
import { getIwmJson } from "@/lib/iwm-raw-client";

const ALLOWED = ["agencyIds", "from", "to", "page", "size"];

/** Vue d'ensemble des caisses d'agence ; le kernel la réserve au propriétaire et à l'administrateur. */
export async function GET(request: Request) {
  const incoming = new URL(request.url).searchParams;
  const query = new URLSearchParams();
  for (const name of ALLOWED) {
    const value = incoming.get(name);
    if (value) query.set(name, value);
  }
  return toBffResponse(
    await getIwmJson(request, `/api/payments/agencies/overview?${query.toString()}`),
  );
}
