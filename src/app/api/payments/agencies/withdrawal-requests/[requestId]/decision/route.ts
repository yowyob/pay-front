import { readJsonBody, toBffResponse } from "@/lib/bff-utils";
import { postIwmJson } from "@/lib/iwm-raw-client";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ requestId: string }> },
) {
  const { requestId } = await params;
  return toBffResponse(
    await postIwmJson(
      request,
      `/api/payments/agencies/withdrawal-requests/${encodeURIComponent(requestId)}/decision`,
      await readJsonBody<unknown>(request),
    ),
  );
}
