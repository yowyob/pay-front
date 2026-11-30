import { toBffResponse } from "@/lib/bff-utils";
import { getIwmJson } from "@/lib/iwm-raw-client";

/** Les portefeuilles que le compte a le droit d'ouvrir. */
export async function GET(request: Request) {
  return toBffResponse(await getIwmJson(request, "/api/payments/wallets/visible"));
}
