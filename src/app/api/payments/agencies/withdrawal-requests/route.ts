import { toBffResponse } from "@/lib/bff-utils";
import { getIwmJson } from "@/lib/iwm-raw-client";

export async function GET(request: Request) {
  return toBffResponse(await getIwmJson(request, "/api/payments/agencies/withdrawal-requests"));
}
