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
import { codeFromLink } from "@/lib/receive-code-link";
import { withBasePath } from "@/lib/base-path";
import { Copy, TriangleAlert } from "lucide-react";
import { useParams, useRouter } from "next/navigation";
import { toast } from "sonner";

/**
 * Page publique d'un code de réception, celle que porte le QR affiché par le bénéficiaire.
 *
 * Sur un téléphone où Yowyob Pay est installée, ce chemin est un lien d'application vérifié :
 * l'application s'ouvre et la page n'est jamais affichée. Ailleurs, elle sert de relais vers la
 * console, où le payeur retrouvera le code déjà rempli.
 *
 * La page n'interroge PAS le noyau. Lire ce qu'un code annonce exige d'être authentifié, et il
 * n'y a aucune raison d'exposer la somme attendue à qui ramasse un lien.
 */
export default function ReceiveCodeLinkPage() {
  const { t } = useLocale();
  const router = useRouter();
  const parametres = useParams<{ code?: string }>();
  const brut = Array.isArray(parametres.code) ? parametres.code[0] : parametres.code;
  const code = codeFromLink(brut);

  if (!code) {
    return (
      <>
        <SiteHeader />
        <main className="container mx-auto px-4 pb-16">
          <Card className="mx-auto mt-10 max-w-md">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <TriangleAlert className="size-5 text-destructive" aria-hidden />
                {t.receiveCodeLink.invalidTitle}
              </CardTitle>
              <CardDescription>{t.receiveCodeLink.invalidBody}</CardDescription>
            </CardHeader>
          </Card>
        </main>
      </>
    );
  }

  return (
    <>
      <SiteHeader />
      <main className="container mx-auto px-4 pb-16">
        <Card className="mx-auto mt-10 max-w-md">
          <CardHeader>
            <CardTitle>{t.receiveCodeLink.title}</CardTitle>
            <CardDescription>{t.receiveCodeLink.body}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <code className="block rounded bg-muted px-3 py-2 text-center font-mono text-2xl tracking-widest text-foreground">
              {code}
            </code>
            <Button
              className="w-full"
              onClick={() =>
                router.push(withBasePath(`/console/wallet?code=${encodeURIComponent(code)}`))
              }
            >
              {t.receiveCodeLink.openWallet}
            </Button>
            <Button
              variant="outline"
              className="w-full"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(code);
                  toast.success(t.receiveCodeLink.copied);
                } catch {
                  // Presse-papiers refusé : le code reste lisible et sélectionnable au-dessus.
                }
              }}
            >
              <Copy className="size-4" aria-hidden />
              {t.receiveCodeLink.copy}
            </Button>
            <p className="text-sm text-muted-foreground">{t.receiveCodeLink.appHint}</p>
          </CardContent>
        </Card>
      </main>
    </>
  );
}
