/**
 * Client SSO Yowyob — à copier dans le serveur (BFF) de chaque front. Node 18+, aucune dépendance.
 *
 * Contrat complet : docs/SSO-CONTRAT.md. Ce module ne s'exécute QUE côté serveur : il manipule la
 * clé du front (clientSecret) et le vérificateur PKCE, qui ne doivent jamais atteindre le navigateur.
 *
 * Parcours :
 *   1. startLogin()      → URL du portail + {state, verifier} à garder dans un cookie HttpOnly ;
 *   2. le portail renvoie le navigateur sur redirectUri?code=…&state=… ;
 *   3. handleCallback()  → vérifie state, échange le code → jetons du noyau ;
 *   4. logoutUrl()       → à la déconnexion, après avoir fermé la session locale.
 */
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

export type YowAuthSsoConfig = {
  /** Portail d'authentification, ex. https://auth-dev.yowyob.com (variable d'environnement). */
  portalUrl: string;
  /** Noyau, ex. http://kernel-core-kernel-layer-1:8080 ou https://kernel-core-dev.yowyob.com. */
  kernelUrl: string;
  /** Identifiant et clé de l'application cliente du front (jamais exposés au navigateur). */
  clientId: string;
  clientSecret: string;
  /** Adresse de retour DÉCLARÉE au noyau pour ce client, ex. https://stockman-dev.yowyob.com/auth/callback. */
  redirectUri: string;
};

export type PendingLogin = {
  /** À comparer au `state` du retour (anti-falsification de requête). */
  state: string;
  /** Vérificateur PKCE : reste sur le serveur, envoyé seulement à l'échange. */
  verifier: string;
};

export type SsoTokens = {
  accessToken: string;
  expiresIn: number;
  refreshToken: string | null;
  refreshExpiresIn: number | null;
  tenantId: string;
  organizationId: string | null;
  /** Agence de la session (null : toute l'organisation). */
  agencyId: string | null;
  userId: string;
};

export class SsoError extends Error {
  readonly code: string;
  readonly status?: number;

  constructor(code: string, message: string, status?: number) {
    super(message);
    this.name = "SsoError";
    this.code = code;
    this.status = status;
  }
}

const base64url = (bytes: Buffer) => bytes.toString("base64url");

/** Étape 1 : URL vers laquelle rediriger le navigateur (boutons « Connexion » et « Créer un compte »). */
export function startLogin(
  config: YowAuthSsoConfig,
  options: {
    prompt?: "login" | "create" | "select_account";
    /** Ouvrir directement cette organisation / agence si la personne y a accès (sinon : choix). */
    organizationId?: string;
    agencyId?: string;
  } = {},
): { url: string; pending: PendingLogin } {
  const verifier = base64url(randomBytes(32)); // 43 caractères, RFC 7636 §4.1
  const challenge = base64url(createHash("sha256").update(verifier, "ascii").digest());
  const state = base64url(randomBytes(24));
  const url = new URL("/authorize", config.portalUrl);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("client_id", config.clientId);
  url.searchParams.set("redirect_uri", config.redirectUri);
  url.searchParams.set("state", state);
  url.searchParams.set("code_challenge", challenge);
  url.searchParams.set("code_challenge_method", "S256");
  url.searchParams.set("scope", "openid");
  if (options.prompt) url.searchParams.set("prompt", options.prompt);
  if (options.organizationId) url.searchParams.set("organization_id", options.organizationId);
  if (options.agencyId) url.searchParams.set("agency_id", options.agencyId);
  return { url: url.toString(), pending: { state, verifier } };
}

/** Étape 3 : à appeler sur la route de redirectUri, avec les paramètres reçus et le cookie de l'étape 1. */
export async function handleCallback(
  config: YowAuthSsoConfig,
  params: URLSearchParams,
  pending: PendingLogin | null,
): Promise<SsoTokens> {
  const code = params.get("code");
  const state = params.get("state");
  if (!pending) throw new SsoError("login_expired", "Aucune connexion en cours : recommencez.");
  if (!code || !state || !sameText(state, pending.state)) {
    throw new SsoError("invalid_state", "Retour de connexion invalide : recommencez.");
  }
  const response = await fetch(`${config.kernelUrl.replace(/\/$/, "")}/oauth2/token`, {
    method: "POST",
    // client_secret_post : identifiant et clé dans le corps. Le noyau ne décode pas l'encodage
    // URL du Basic : une clé contenant « + », « / » ou « = » y échouerait.
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: config.clientId,
      client_secret: config.clientSecret,
      grant_type: "authorization_code",
      code,
      redirect_uri: config.redirectUri,
      code_verifier: pending.verifier,
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
  const body = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (!response.ok) {
    throw new SsoError(String(body.error ?? "token_error"),
      "La connexion n'a pas pu être finalisée : recommencez.", response.status);
  }
  return {
    accessToken: String(body.access_token),
    expiresIn: Number(body.expires_in ?? 0),
    refreshToken: typeof body.refresh_token === "string" ? body.refresh_token : null,
    refreshExpiresIn: typeof body.refresh_expires_in === "number" ? body.refresh_expires_in : null,
    tenantId: String(body.tenant_id),
    organizationId: typeof body.organization_id === "string" ? body.organization_id : null,
    agencyId: typeof body.agency_id === "string" ? body.agency_id : null,
    userId: String(body.user_id),
  };
}

/** Étape 4 : après avoir détruit la session du front, renvoyer le navigateur ici. */
export function logoutUrl(config: YowAuthSsoConfig, returnTo?: string): string {
  const url = new URL("/logout", config.portalUrl);
  if (returnTo) url.searchParams.set("post_logout_redirect_uri", returnTo);
  return url.toString();
}

function sameText(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}
