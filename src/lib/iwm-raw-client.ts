import { getIwmEnv } from "./env";
import { buildIwmRequestHeaders } from "./iwm-headers";

/**
 * Appel direct au kernel pour les routes absentes des types générés (`schemas-payment.d.ts`
 * est figé à la dernière génération). Même en-têtes et même base d'URL que le client typé :
 * seule la vérification de type au build est perdue, pas la sécurité.
 */
export async function postIwmJson(
  request: Request,
  path: string,
  body: unknown,
): Promise<{ data: unknown; response: Response }> {
  return sendIwmJson("POST", request, path, body);
}

/** PUT vers le kernel pour une route absente des types générés (même en-têtes que {@link postIwmJson}). */
export async function putIwmJson(
  request: Request,
  path: string,
  body: unknown,
): Promise<{ data: unknown; response: Response }> {
  return sendIwmJson("PUT", request, path, body);
}

async function sendIwmJson(
  method: "POST" | "PUT",
  request: Request,
  path: string,
  body: unknown,
): Promise<{ data: unknown; response: Response }> {
  const { baseUrl } = getIwmEnv();
  const headers = new Headers(buildIwmRequestHeaders(request));
  headers.set("content-type", "application/json");

  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: JSON.stringify(body ?? {}),
  });

  const text = await response.text();
  const data = text.trim() ? (JSON.parse(text) as unknown) : null;
  return { data, response };
}

/** GET vers le kernel pour une route absente des types générés (même en-têtes que {@link postIwmJson}). */
export async function getIwmJson(
  request: Request,
  path: string,
): Promise<{ data: unknown; response: Response }> {
  const { baseUrl } = getIwmEnv();
  const response = await fetch(`${baseUrl}${path}`, {
    method: "GET",
    headers: new Headers(buildIwmRequestHeaders(request)),
  });

  const text = await response.text();
  const data = text.trim() ? (JSON.parse(text) as unknown) : null;
  return { data, response };
}

/** DELETE vers le kernel pour une route absente des types générés (même en-têtes que {@link postIwmJson}). */
export async function deleteIwmJson(
  request: Request,
  path: string,
): Promise<{ data: unknown; response: Response }> {
  const { baseUrl } = getIwmEnv();
  const response = await fetch(`${baseUrl}${path}`, {
    method: "DELETE",
    headers: new Headers(buildIwmRequestHeaders(request)),
  });

  const text = await response.text();
  const data = text.trim() ? (JSON.parse(text) as unknown) : null;
  return { data, response };
}
