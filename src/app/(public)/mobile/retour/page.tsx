"use client";

import { SiteHeader } from "@/components/layout/site-header";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { useLocale } from "@/i18n/locale-provider";
import { Loader2, TriangleAlert } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useMemo } from "react";

/**
 * Retour de connexion de l'application mobile.
 *
 * Le noyau n'accepte que des adresses de retour en https ; un schéma privé comme
 * « yowpay:// » y est refusé. L'application mobile fait donc porter le code
 * d'autorisation par cette page, qui le repasse à l'application. C'est le pont, et il
 * n'existe que pour cela : la page ne lit pas le code, ne l'affiche pas, et ne
 * l'envoie nulle part ailleurs.
 *
 * Le transfert emploie « location.replace » et non un lien : l'adresse portant le code
 * ne doit pas rester dans l'historique du navigateur.
 */
const SCHEMA_APPLICATION = "yowpay";
const CHEMIN_APPLICATION = "retour";

function construireAdresseApplication(parametres: URLSearchParams) {
  // La chaîne est recopiée telle quelle : le code et l'état doivent parvenir à
  // l'application mot pour mot, sinon la vérification PKCE échoue de son côté.
  const requete = parametres.toString();
  return `${SCHEMA_APPLICATION}://${CHEMIN_APPLICATION}${requete ? `?${requete}` : ""}`;
}

function ContenuRetourMobile() {
  const { t } = useLocale();
  const parametres = useSearchParams();

  const refus = parametres.get("error");
  const motifDuRefus = parametres.get("error_description");
  const code = parametres.get("code");

  const adresseApplication = useMemo(
    () => construireAdresseApplication(new URLSearchParams(parametres.toString())),
    [parametres],
  );

  // Aucun état ici, et c'est voulu : ce transfert quitte la page. Retenir « c'est parti »
  // dans un état ne servirait qu'à redessiner un écran qui disparaît, au prix d'un setState
  // appelé depuis un effet.
  const transferer = useCallback(() => {
    window.location.replace(adresseApplication);
  }, [adresseApplication]);

  useEffect(() => {
    // Rien à transférer tant que le portail n'a rendu ni code ni refus : une arrivée
    // directe sur cette adresse ne doit pas ouvrir l'application.
    if (!code && !refus) {
      return;
    }
    transferer();
  }, [code, refus, transferer]);

  if (refus) {
    return (
      <Card className="mx-auto mt-10 max-w-md">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <TriangleAlert className="size-5 text-destructive" aria-hidden />
            {t.mobileReturn.refusedTitle}
          </CardTitle>
          <CardDescription>{motifDuRefus ?? t.mobileReturn.refusedBody}</CardDescription>
        </CardHeader>
        <CardContent>
          <Button className="w-full" onClick={transferer}>
            {t.mobileReturn.openApp}
          </Button>
        </CardContent>
      </Card>
    );
  }

  if (!code) {
    return (
      <Card className="mx-auto mt-10 max-w-md">
        <CardHeader>
          <CardTitle>{t.mobileReturn.directTitle}</CardTitle>
          <CardDescription>{t.mobileReturn.directBody}</CardDescription>
        </CardHeader>
      </Card>
    );
  }

  return (
    <Card className="mx-auto mt-10 max-w-md">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Loader2 className="size-5 animate-spin" aria-hidden />
          {t.mobileReturn.title}
        </CardTitle>
        <CardDescription>{t.mobileReturn.body}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <Button className="w-full" onClick={transferer}>
          {t.mobileReturn.openApp}
        </Button>
        <p className="text-sm text-muted-foreground">{t.mobileReturn.hint}</p>
      </CardContent>
    </Card>
  );
}

export default function PageRetourMobile() {
  return (
    <>
      <SiteHeader />
      <main className="container mx-auto px-4 pb-16">
        <Suspense
          fallback={
            <div className="mt-10 flex justify-center">
              <Loader2 className="size-6 animate-spin" aria-hidden />
            </div>
          }
        >
          <ContenuRetourMobile />
        </Suspense>
      </main>
    </>
  );
}
