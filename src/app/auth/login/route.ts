import { publicPage, rememberLogin, safeReturnTo, yowAuthConfig } from "@/lib/yowauth";
import { startLogin } from "@/lib/yowauth-sso";
import { NextResponse, type NextRequest } from "next/server";

export const dynamic = "force-dynamic";

/** Part vers YowAuth : connexion, création de compte, ou nouveau choix d'organisation. */
export function GET(request: NextRequest) {
  const config = yowAuthConfig();
  if (!config) return NextResponse.redirect(publicPage("/login?etat=indisponible"), 303);
  const params = request.nextUrl.searchParams;
  const prompt =
    params.get("creer") === "1" ? "create" : params.get("choisir") === "1" ? "select_account" : undefined;
  const { url, pending } = startLogin(config, prompt ? { prompt } : {});
  const response = NextResponse.redirect(url, 303);
  rememberLogin(response, { ...pending, returnTo: safeReturnTo(params.get("returnTo")) });
  return response;
}
