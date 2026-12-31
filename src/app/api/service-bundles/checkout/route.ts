import { asJsonBody, readJsonBody, toBffResponse } from "@/lib/bff-utils";
import { getIwmEnv } from "@/lib/env";
import { createIwmPaymentClient } from "@/lib/iwm-payment-client";
import { getSessionFromRequest } from "@/lib/session-cookies";
import type { components } from "@/types/schemas-payment";

type ServiceBundleCheckoutRequest =
  components["schemas"]["ServiceBundleCheckoutRequest"];

export async function POST(request: Request) {
  const body = await readJsonBody<ServiceBundleCheckoutRequest>(request);
  const { clientId, payerReference } = getIwmEnv();
  const session = getSessionFromRequest(request);
  const client = createIwmPaymentClient(request);
  const result = await client.POST("/api/service-bundles/checkout", {
    // Le noyau n'accepte plus callbackUrl ni failureCallbackUrl sur ce flux : son contrôleur
    // ne les lit pas et passe null à la passerelle. Les envoyer ne faisait rien. Le retour
    // après paiement est un défaut ouvert côté noyau, pas quelque chose que ce relais règle.
    body: {
      ...asJsonBody(body),
      clientId: body?.clientId ?? clientId,
      payerReference: body?.payerReference ?? payerReference,
      organizationId: body?.organizationId ?? session.organizationId,
    },
  });
  return toBffResponse(result);
}
