import { readJsonBody, toBffResponse } from "@/lib/bff-utils";
import { getIwmJson, putIwmJson } from "@/lib/iwm-raw-client";

type Context = { params: Promise<{ agencyId: string }> };

async function path({ params }: Context) {
  const { agencyId } = await params;
  return `/api/payments/agencies/${encodeURIComponent(agencyId)}/withdrawal-policy`;
}

export async function GET(request: Request, context: Context) {
  return toBffResponse(await getIwmJson(request, await path(context)));
}

export async function PUT(request: Request, context: Context) {
  return toBffResponse(
    await putIwmJson(request, await path(context), await readJsonBody<unknown>(request)),
  );
}
