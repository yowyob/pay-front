import { applySessionCookies, clearSessionCookies } from "@/lib/session-cookies";
import { forgetLogin, PENDING_COOKIE, publicPage, readLogin, yowAuthConfig } from "@/lib/yowauth";
import { handleCallback, SsoError } from "@/lib/yowauth-sso";
import { NextResponse, type NextRequest } from "next/server";

export const dynamic = "force-dynamic";

/** Retour de YowAuth : le code devient une session, gardée hors de portée de la page. */
export async function GET(request: NextRequest) {
  const pending = readLogin(request.cookies.get(PENDING_COOKIE)?.value);
  const config = yowAuthConfig();
  try {
    if (!config) throw new SsoError("not_configured", "YowAuth n'est pas configuré.");
    const tokens = await handleCallback(config, request.nextUrl.searchParams, pending);
    const response = NextResponse.redirect(publicPage(pending?.returnTo ?? "/console"), 303);
    // Rien de la session précédente ne doit survivre : ni son organisation, ni son portefeuille.
    clearSessionCookies(response);
    applySessionCookies(response, {
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken ?? undefined,
      accessExpiresInSeconds: tokens.expiresIn,
      refreshExpiresInSeconds: tokens.refreshExpiresIn ?? undefined,
      tenantId: tokens.tenantId,
      organizationId: tokens.organizationId ?? undefined,
    });
    forgetLogin(response);
    return response;
  } catch (error) {
    console.warn(`[GET] /auth/callback : ${error instanceof SsoError ? error.code : "unreachable"}`);
    const response = NextResponse.redirect(publicPage("/login?etat=echec"), 303);
    forgetLogin(response);
    return response;
  }
}
