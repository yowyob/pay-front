import { asJsonBody, readJsonBody, toBffResponse } from "@/lib/bff-utils";
import { getIwmEnv } from "@/lib/env";
import { createIwmPaymentClient } from "@/lib/iwm-payment-client";
import type { components } from "@/types/schemas-payment";

type WalletRechargeRequest = components["schemas"]["WalletRechargeRequest"];

export async function POST(
  request: Request,
  { params }: { params: Promise<{ walletId: string }> },
) {
  const { walletId } = await params;
  const body = await readJsonBody<WalletRechargeRequest>(request);
  const { clientId, payerReference } = getIwmEnv();

  const client = createIwmPaymentClient(request);
  const result = await client.POST("/api/payments/wallets/{walletId}/recharge", {
    params: { path: { walletId } },
    // Le noyau n'accepte plus callbackUrl ni failureCallbackUrl sur ce flux : son contrôleur
    // ne les lit pas et passe null à la passerelle. Les envoyer ne faisait rien. Le retour
    // après paiement est un défaut ouvert côté noyau, pas quelque chose que ce relais règle.
    body: {
      ...asJsonBody(body),
      clientId: body?.clientId ?? clientId,
      payerReference: body?.payerReference ?? payerReference,
      currency: body?.currency ?? "XAF",
    },
  });
  return toBffResponse(result);
}
