"use client";

import { AgencyOverview } from "@/components/console/agency-overview";
import { useLocale } from "@/i18n/locale-provider";

export default function AgenciesPage() {
  const { t } = useLocale();
  return (
    <>
      <div className="yypay:mb-8">
        <h1 className="yypay:text-2xl yypay:font-bold yypay:text-foreground yypay:sm:text-3xl">
          {t.agencies.title}
        </h1>
        <p className="yypay:mt-2 yypay:text-muted-foreground">{t.agencies.description}</p>
      </div>
      <AgencyOverview />
    </>
  );
}
