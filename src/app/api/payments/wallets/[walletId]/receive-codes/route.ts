import { toBffResponse } from "@/lib/bff-utils";
import { postIwmJson } from "@/lib/iwm-raw-client";

/**
 * Code de réception jetable (dix minutes par défaut, un seul transfert) à communiquer à
 * l'expéditeur.
 *
 * Le corps est relayé tel quel : il peut porter la somme attendue et son motif, que le noyau
 * valide. Un corps absent reste accepté — c'est le cas d'un code à montant libre.
 */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ walletId: string }> },
) {
  const { walletId } = await params;
  const body = await request
    .clone()
    .json()
    .catch(() => ({}));
  const result = await postIwmJson(
    request,
    `/api/payments/wallets/${encodeURIComponent(walletId)}/receive-codes`,
    body,
  );
  return toBffResponse(result);
}
