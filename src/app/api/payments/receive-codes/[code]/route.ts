import { toBffResponse } from "@/lib/bff-utils";
import { getIwmJson } from "@/lib/iwm-raw-client";

/**
 * Ce qu'un code de réception annonce : le portefeuille destinataire, la somme attendue si elle est
 * fixée, le motif, l'échéance. Le code n'est pas consommé.
 *
 * Le noyau borne cette route en nombre d'appels par acteur : elle dit si un code existe.
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ code: string }> },
) {
  const { code } = await params;
  const result = await getIwmJson(
    request,
    `/api/payments/receive-codes/${encodeURIComponent(code)}`,
  );
  return toBffResponse(result);
}
