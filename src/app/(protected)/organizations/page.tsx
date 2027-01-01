"use client";

import { ConsoleHeader } from "@/components/layout/console-header";
import { Button } from "@/components/ui/button";
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useLocale } from "@/i18n/locale-provider";
import { bffGet, bffPostEnvelope } from "@/lib/bff-client";
import {
  consolePath,
  hardNavigate,
  mfaPath as buildMfaPath,
} from "@/lib/auth-wizard-navigation";
import { getOrganizationsForContext } from "@/lib/tenant-context";
import { useAuthWizardStore } from "@/stores/auth-wizard-store";
import type { components } from "@/types/schemas-auth";
import { Building2, Loader2 } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

type DiscoverLoginContextsResponse =
  components["schemas"]["DiscoverLoginContextsResponse"];
type UserMembershipResponse = components["schemas"]["UserMembershipResponse"];

type OrgOption = {
  organizationId: string;
  organizationCode?: string;
  displayName?: string;
  longName?: string;
  contextId?: string;
  selectionToken?: string;
};

function mapMembershipsToOrgs(
  memberships: UserMembershipResponse[],
): OrgOption[] {
  const grouped = new Map<string, OrgOption>();

  for (const membership of memberships) {
    if (!membership.organizationId) continue;

    grouped.set(membership.organizationId, {
      organizationId: membership.organizationId,
      organizationCode: membership.organizationCode,
      displayName: membership.organizationName,
      longName: membership.organizationName,
    });
  }

  return Array.from(grouped.values());
}

export default function OrganizationsPage() {
  return (
    <Suspense
      fallback={
        <div className="yypay:flex yypay:min-h-full yypay:items-center yypay:justify-center yypay:bg-background">
          <Loader2 className="yypay:h-8 yypay:w-8 yypay:animate-spin yypay:text-primary" />
        </div>
      }
    >
      <OrganizationsPageContent />
    </Suspense>
  );
}

function OrganizationsPageContent() {
  const router = useRouter();
  const { t } = useLocale();
  const searchParams = useSearchParams();
  const returnTo = searchParams.get("returnTo");
  const {
    email,
    password,
    hasCredentials,
    discoverData,
    selectedContextId,
    selectionToken,
    setSelectionToken,
    setDiscoverData,
    setMfaToken,
    setPendingOrganizationId,
    clearSensitive,
  } = useAuthWizardStore();
  const [loading, setLoading] = useState(true);
  const [selecting, setSelecting] = useState<string | null>(null);
  const [orgs, setOrgs] = useState<OrgOption[]>([]);
  // L'effet se relance quand la découverte arrive : sans ce repère, deux entrées, donc deux codes.
  const entered = useRef(false);

  useEffect(() => {
    /** Une seule organisation : on y entre. Vrai tant que la page doit rester en attente. */
    async function show(found: OrgOption[]): Promise<boolean> {
      setOrgs(found);
      if (new Set(found.map((org) => org.organizationId)).size !== 1) return false;
      if (entered.current) return true;
      entered.current = true;
      return handleSelect(found[0]);
    }

    function mapContextOrganizations(
      data: DiscoverLoginContextsResponse,
      contextId: string,
    ): OrgOption[] {
      const organizations = getOrganizationsForContext(data, contextId);
      return organizations
        .filter((org): org is typeof org & { organizationId: string } =>
          Boolean(org.organizationId),
        )
        .map((org) => ({
          organizationId: org.organizationId,
          organizationCode: org.organizationCode,
          displayName: org.displayName,
          longName: org.longName,
          contextId,
          selectionToken: data.selectionToken,
        }));
    }

    async function loadFromDiscoverContexts(): Promise<OrgOption[] | null> {
      if (discoverData?.selectionToken && selectedContextId) {
        const fromStore = mapContextOrganizations(
          discoverData,
          selectedContextId,
        );
        if (fromStore.length > 0) {
          return fromStore;
        }
      }

      if (!hasCredentials()) {
        return null;
      }

      const result = await bffPostEnvelope<DiscoverLoginContextsResponse>(
        "/api/auth/discover-contexts",
        { principal: email, password },
      );
      const data = result.data;
      if (!data?.selectionToken) {
        throw new Error(t.organizations.loadError);
      }

      setDiscoverData(data);
      setSelectionToken(data.selectionToken);

      const contextId =
        selectedContextId ||
        data.contexts?.find((context) => context.contextId)?.contextId;
      if (!contextId) {
        return null;
      }

      const discovered = mapContextOrganizations(data, contextId);
      return discovered.length > 0 ? discovered : null;
    }

    async function loadFromMemberships(): Promise<OrgOption[] | null> {
      const memberships = await bffGet<UserMembershipResponse[]>(
        "/api/auth/me/memberships",
      );
      if (!Array.isArray(memberships)) {
        return null;
      }

      const mapped = mapMembershipsToOrgs(memberships);
      return mapped.length > 0 ? mapped : null;
    }

    async function loadOrganizations() {
      let waiting = false;
      try {
        // Après connexion, discover-contexts est la source fiable (contextId + selectionToken).
        const discovered = await loadFromDiscoverContexts();
        if (discovered) {
          waiting = await show(discovered);
          return;
        }

        try {
          const fromMemberships = await loadFromMemberships();
          if (fromMemberships) {
            waiting = await show(fromMemberships);
            return;
          }
        } catch {
          // Session expirée ou memberships indisponibles.
        }

        if (!hasCredentials() && !discoverData?.selectionToken) {
          toast.error(t.auth.sessionExpired);
          router.replace("/login");
          return;
        }

        toast.error(t.organizations.noneAvailable);
      } catch (error) {
        toast.error(
          error instanceof Error ? error.message : t.organizations.loadGenericError,
        );
      } finally {
        if (!waiting) setLoading(false);
      }
    }

    void loadOrganizations();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    email,
    password,
    hasCredentials,
    router,
    discoverData,
    selectedContextId,
    setDiscoverData,
    setSelectionToken,
  ]);

  const uniqueOrgs = useMemo(() => {
    const map = new Map<string, OrgOption>();
    for (const org of orgs) {
      map.set(org.organizationId, org);
    }
    return Array.from(map.values());
  }, [orgs]);

  async function resolveSelectionContext(org: OrgOption) {
    if (org.selectionToken && org.contextId) {
      return {
        selectionToken: org.selectionToken,
        contextId: org.contextId,
      };
    }

    if (selectionToken && selectedContextId) {
      return {
        selectionToken,
        contextId: selectedContextId,
      };
    }

    if (!hasCredentials()) {
      throw new Error(t.auth.sessionExpired);
    }

    const result = await bffPostEnvelope<DiscoverLoginContextsResponse>(
      "/api/auth/discover-contexts",
      { principal: email, password },
    );
    const data = result.data;
    if (!data?.selectionToken) {
      throw new Error(t.organizations.loadError);
    }

    setSelectionToken(data.selectionToken);

    const matchingContext = data.contexts?.find((context) =>
      context.organizations?.some(
        (item) => item.organizationId === org.organizationId,
      ),
    );
    const contextId = matchingContext?.contextId;
    if (!contextId) {
      throw new Error(t.organizations.contextNotFound);
    }

    return {
      selectionToken: data.selectionToken,
      contextId,
    };
  }

  /** Entre dans l'organisation. Vrai si la page est en train de changer. */
  async function handleSelect(org: OrgOption): Promise<boolean> {
    setSelecting(org.organizationId);
    try {
      // Ordre voulu par le noyau : tenant, puis organisation, puis UN select-context, puis le MFA.
      // Se connecter d'abord (au choix du tenant) puis rappeler select-context avec le jeton de
      // sélection d'origine redemandait un code MFA juste après le premier — bloqué par la limite
      // d'envoi (« A code was already sent recently »).
      const { selectionToken, contextId } = await resolveSelectionContext(org);

      // MFA exigé : le noyau répond 202 avec le jeton à la racine (MfaRequiredResponse :
      // nextStep, mfaToken), pas dans `session` — sinon on partait sans session vers la console.
      const selected = await bffPostEnvelope<{
        mfaToken?: string;
        session?: { accessToken?: string; sessionToken?: string };
      }>("/api/auth/select-context", {
        selectionToken,
        contextId,
        organizationId: org.organizationId,
      });
      const pendingMfaToken = selected.data?.mfaToken;
      const session = selected.data?.session;
      if (pendingMfaToken) {
        setMfaToken(pendingMfaToken);
        setPendingOrganizationId(org.organizationId);
        toast.success(t.auth.mfaCodeSent);
        // La session confirmée par le code sera déjà scopée à cette organisation : on ira à la console.
        hardNavigate(`${buildMfaPath(returnTo)}&next=console`);
        return true;
      }
      if (!session?.accessToken && !session?.sessionToken) {
        throw new Error(t.auth.invalidLoginResponse);
      }
      clearSensitive();
      toast.success(t.organizations.selected);
      hardNavigate(consolePath(returnTo));
      return true;
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : t.organizations.selectError,
      );
      return false;
    } finally {
      setSelecting(null);
    }
  }

  return (
    <div className="yypay:flex yypay:min-h-full yypay:flex-col yypay:bg-background">
      <ConsoleHeader title={t.organizations.headerTitle} />
      <main id="contenu" tabIndex={-1} className="yypay:focus:outline-none yypay:mx-auto yypay:w-full yypay:max-w-6xl yypay:flex-1 yypay:px-4 yypay:py-8 yypay:sm:px-6">
        <div className="yypay:mb-8">
          <h1 className="yypay:text-2xl yypay:font-bold yypay:text-foreground yypay:sm:text-3xl">
            {t.organizations.title}
          </h1>
          <p className="yypay:mt-2 yypay:text-muted-foreground">
            {t.organizations.description}
          </p>
        </div>

        {loading && (
          <div className="yypay:grid yypay:grid-cols-1 yypay:gap-4 yypay:md:grid-cols-2 yypay:lg:grid-cols-3">
            {Array.from({ length: 3 }).map((_, index) => (
              <Skeleton key={index} className="yypay:h-40" />
            ))}
          </div>
        )}

        {!loading && uniqueOrgs.length === 0 && (
          <Card>
            <CardHeader>
              <CardTitle>{t.organizations.emptyTitle}</CardTitle>
              <CardDescription>
                {t.organizations.emptyDescription}
              </CardDescription>
            </CardHeader>
          </Card>
        )}

        <div className="yypay:grid yypay:grid-cols-1 yypay:gap-4 yypay:md:grid-cols-2 yypay:lg:grid-cols-3">
          {uniqueOrgs.map((org) => (
            <Card key={org.organizationId} className="yypay:flex yypay:flex-col">
              <CardHeader>
                <div className="yypay:flex yypay:items-start yypay:justify-between yypay:gap-2">
                  <div className="yypay:flex yypay:items-center yypay:gap-2">
                    <Building2 className="yypay:h-5 yypay:w-5 yypay:text-primary" />
                    <CardTitle className="yypay:text-lg">
                      {org.displayName ?? org.longName ?? org.organizationCode}
                    </CardTitle>
                  </div>
                </div>
                <CardDescription>{org.organizationCode}</CardDescription>
              </CardHeader>
              <CardContent className="yypay:mt-auto">
                <Button
                  className="yypay:w-full"
                  onClick={() => handleSelect(org)}
                  disabled={selecting === org.organizationId}
                >
                  {selecting === org.organizationId && (
                    <Loader2 className="yypay:h-4 yypay:w-4 yypay:animate-spin" />
                  )}
                  {t.organizations.manageCta}
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      </main>
    </div>
  );
}
