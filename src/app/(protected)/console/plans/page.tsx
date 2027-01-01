"use client";

import { useConsoleData } from "@/components/console/console-data-provider";
import { PlansGrid } from "@/components/console/plans-grid";
import { ApplicationPlans } from "@/components/plans/application-plans";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useLocale } from "@/i18n/locale-provider";
import { bffGet } from "@/lib/bff-client";
import { EMPTY_CATALOG, type OfferCatalog, type OfferSubscription } from "@/lib/offer-terms";
import { useCallback, useEffect, useState } from "react";

type Offers = { catalog: OfferCatalog; subscriptions: OfferSubscription[] };

/** Le noyau sert les deux systèmes : tant qu'aucun plan d'application ne se vend, l'ancienne grille reste. */
async function loadOffers(): Promise<Offers> {
  const [catalog, subscriptions] = await Promise.all([
    bffGet<Partial<OfferCatalog>>("/api/plans/offers/catalog"),
    bffGet<OfferSubscription[]>("/api/plans/offers/subscriptions"),
  ]);
  return { catalog: { ...EMPTY_CATALOG, ...catalog }, subscriptions: subscriptions ?? [] };
}

export default function PlansPage() {
  const { refreshKey, refreshWallet } = useConsoleData();
  const { t } = useLocale();
  const [offers, setOffers] = useState<Offers | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    () =>
      loadOffers()
        .then((found) => {
          setOffers(found);
          setError(null);
        })
        .catch((cause: Error) => setError(cause.message)),
    [],
  );

  useEffect(() => {
    void load();
  }, [load, refreshKey]);

  return (
    <>
      <div className="yypay:mb-8">
        <h1 className="yypay:text-2xl yypay:font-bold yypay:text-foreground yypay:sm:text-3xl">
          {t.pages.plans.title}
        </h1>
        <p className="yypay:mt-2 yypay:text-muted-foreground">
          {t.pages.plans.description}
        </p>
      </div>
      {!offers && !error && <Skeleton className="yypay:h-64 yypay:rounded-2xl" />}
      {!offers && error && (
        <div className="yypay:space-y-3">
          <p role="alert" className="yypay:text-sm yypay:text-destructive">{error}</p>
          <Button variant="outline" onClick={() => void load()}>{t.offers.retry}</Button>
        </div>
      )}
      {offers && offers.catalog.plans.length === 0 && <PlansGrid refreshKey={refreshKey} />}
      {offers && offers.catalog.plans.length > 0 && (
        <ApplicationPlans
          catalog={offers.catalog}
          subscriptions={offers.subscriptions}
          onChanged={async () => {
            await Promise.all([load(), refreshWallet()]);
          }}
        />
      )}
    </>
  );
}
