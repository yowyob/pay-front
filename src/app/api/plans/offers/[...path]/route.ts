import { readJsonBody, toBffResponse } from "@/lib/bff-utils";
import { deleteIwmJson, getIwmJson, postIwmJson } from "@/lib/iwm-raw-client";
import { NextResponse } from "next/server";

/**
 * Plans et packages d'application : relais vers `/api/plans/…` du noyau, limité aux routes de
 * l'acheteur. Le noyau vérifie lui-même que l'appelant engage bien son organisation.
 */
const CODE = "[A-Za-z0-9_.-]+";
const ALLOWED: Record<"GET" | "POST" | "DELETE", RegExp> = {
  GET: new RegExp(`^(catalog|subscriptions|${CODE}/change|packages/${CODE}/quote)$`),
  POST: new RegExp(
    `^(${CODE}/trial|${CODE}/(purchase|change)(/challenge)?|packages/${CODE}/purchase(/challenge)?|subscriptions/${CODE}/(cancel|automatic-renewal(/challenge)?))$`,
  ),
  DELETE: new RegExp(`^subscriptions/${CODE}/automatic-renewal$`),
};

type Context = { params: Promise<{ path: string[] }> };

async function target(
  request: Request,
  { params }: Context,
  method: keyof typeof ALLOWED,
): Promise<string | null> {
  const path = (await params).path.join("/");
  if (path.includes("..") || !ALLOWED[method].test(path)) return null;
  const organizationId = new URL(request.url).searchParams.get("organizationId");
  return `/api/plans/${path}${organizationId ? `?organizationId=${encodeURIComponent(organizationId)}` : ""}`;
}

const unknown = () =>
  NextResponse.json({ success: false, message: "Route inconnue." }, { status: 404 });

export async function GET(request: Request, context: Context) {
  const path = await target(request, context, "GET");
  return path ? toBffResponse(await getIwmJson(request, path)) : unknown();
}

export async function POST(request: Request, context: Context) {
  const path = await target(request, context, "POST");
  return path
    ? toBffResponse(await postIwmJson(request, path, await readJsonBody(request)))
    : unknown();
}

export async function DELETE(request: Request, context: Context) {
  const path = await target(request, context, "DELETE");
  return path ? toBffResponse(await deleteIwmJson(request, path)) : unknown();
}
