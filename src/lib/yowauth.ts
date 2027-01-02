import { getIwmEnv } from "@/lib/env";
import type { PendingLogin, YowAuthSsoConfig } from "@/lib/yowauth-sso";
import type { NextResponse } from "next/server";

/**
 * Ce site n'a pas de formulaire de connexion : le mot de passe ne se tape que sur YowAuth, et le
 * noyau refuse toute connexion venue d'une autre application.
 */
const PENDING_COOKIE = "yy_pay_login_pending";
const PENDING_SECONDS = 600;

type Pending = PendingLogin & { returnTo: string };

/** Adresse publique d'une page : derrière le proxy, l'adresse vue par le serveur n'est pas la bonne. */
export function publicPage(path: string): string {
  const base = (process.env.APP_BASE_URL || "http://localhost:3000").replace(/\/$/, "");
  return `${base}${path}`;
}

/** Null tant que l'adresse du portail manque : l'écran le dit, au lieu d'une page en erreur. */
export function yowAuthConfig(): YowAuthSsoConfig | null {
  const portalUrl = process.env.YOWAUTH_URL?.trim();
  if (!portalUrl) return null;
  const { baseUrl, clientId, apiKey } = getIwmEnv();
  return {
    portalUrl,
    kernelUrl: baseUrl,
    clientId,
    clientSecret: apiKey,
    redirectUri: process.env.YOWAUTH_REDIRECT_URI?.trim() || publicPage("/auth/callback"),
  };
}

/** Une page de ce site, rien d'autre : sinon un lien piégé renverrait ailleurs après la connexion. */
export function safeReturnTo(value: string | null | undefined): string {
  if (!value || !/^\/(?![/\\])[\w\-./?=&%~]*$/.test(value)) return "/console";
  return /^\/(auth\/|login|tenants|organizations)/.test(value) ? "/console" : value;
}

function pendingOptions(maxAge: number) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge,
  };
}

export function rememberLogin(response: NextResponse, pending: Pending): void {
  response.cookies.set(PENDING_COOKIE, JSON.stringify(pending), pendingOptions(PENDING_SECONDS));
}

/** À effacer sur toute réponse du retour : un retour rejoué ne trouve plus rien. */
export function forgetLogin(response: NextResponse): void {
  response.cookies.set(PENDING_COOKIE, "", pendingOptions(0));
}

export function readLogin(raw: string | undefined): Pending | null {
  try {
    const value = JSON.parse(raw ?? "") as Partial<Pending>;
    return typeof value.state === "string" && typeof value.verifier === "string"
      ? { state: value.state, verifier: value.verifier, returnTo: safeReturnTo(value.returnTo) }
      : null;
  } catch {
    return null;
  }
}

export { PENDING_COOKIE };
