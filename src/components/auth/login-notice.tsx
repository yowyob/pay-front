"use client";

import { SiteHeader } from "@/components/layout/site-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useLocale } from "@/i18n/locale-provider";
import { withBasePath } from "@/lib/base-path";
import Link from "next/link";

/** Ce qu'on dit quand la connexion n'a pas abouti. */
export function LoginNotice({
  state,
  returnTo,
}: {
  state: "echec" | "indisponible";
  returnTo: string;
}) {
  const { t } = useLocale();
  const go = (extra = "") => withBasePath(`/auth/login?returnTo=${encodeURIComponent(returnTo)}${extra}`);

  return (
    <div className="yypay:flex yypay:min-h-full yypay:flex-col yypay:bg-background">
      <SiteHeader />
      <main id="contenu" tabIndex={-1} className="yypay:focus:outline-none yypay:flex yypay:flex-1 yypay:items-center yypay:justify-center yypay:px-4 yypay:py-10">
        <Card className="yypay:w-full yypay:max-w-lg yypay:shadow-md">
          <CardHeader>
            <CardTitle className="yypay:text-2xl">
              {t.login.title}
            </CardTitle>
            <CardDescription role="alert">
              {state === "indisponible" ? t.login.unavailable : t.login.failed}
            </CardDescription>
          </CardHeader>
          <CardContent className="yypay:space-y-3">
            {/* Liens simples, pas <Link> : ces adresses quittent le site. */}
            <Button asChild className="yypay:w-full">
              <a href={go()}>{t.login.signIn}</a>
            </Button>
            <Button asChild variant="outline" className="yypay:w-full">
              <a href={go("&creer=1")}>{t.login.signUp}</a>
            </Button>
            <p className="yypay:text-center yypay:text-sm">
              <Link href="/" className="yypay:text-primary yypay:underline">{t.login.backHome}</Link>
            </p>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
