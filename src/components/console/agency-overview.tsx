"use client";

import { AgencyTillPanel } from "@/components/console/agency-till-panel";
import { AgencyWithdrawalRequests } from "@/components/console/agency-withdrawal-requests";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { toIntlTag } from "@/i18n/format";
import { useLocale } from "@/i18n/locale-provider";
import { BffError, bffGet, bffPost } from "@/lib/bff-client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

export type Till = {
  agencyId: string;
  agencyName: string;
  walletId: string | null;
  balance: number;
};

type VisibleWallet = {
  scope: "PERSONAL" | "ORGANIZATION" | "AGENCY";
  agencyId?: string | null;
  agencyName?: string | null;
  wallet?: { id: string; balance: number } | null;
};

type Overview = {
  agencies: Array<Till & { frozen: number; in: number; out: number; withdrawn: number }>;
  balance: number;
  frozen: number;
  in: number;
  out: number;
  withdrawn: number;
  movements: Array<{
    id: string;
    agencyName: string;
    type: string;
    credit: boolean;
    amount: number;
    reference?: string | null;
    createdAt: string;
  }>;
  movementCount: number;
};

const PAGE_SIZE = 25;

/** Bornes d'une journée locale : « au 30 » comprend toute la journée du 30. */
function dayStart(day: string) {
  return new Date(`${day}T00:00:00`);
}

function periodQuery(from: string, to: string) {
  const query = new URLSearchParams();
  if (from) query.set("from", dayStart(from).toISOString());
  if (to) {
    const end = dayStart(to);
    end.setDate(end.getDate() + 1);
    query.set("to", end.toISOString());
  }
  return query;
}

/**
 * Caisses d'agence. Le propriétaire et l'administrateur de l'organisation ont la vue d'ensemble
 * (toutes les agences, quelques-unes ou une seule) ; un responsable d'agence, sa caisse.
 */
export function AgencyOverview() {
  const { t, locale } = useLocale();
  const [tills, setTills] = useState<Till[] | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(0);
  const [overview, setOverview] = useState<Overview | null>(null);
  // null : pas encore su ; false : responsable d'agence, sans vue d'ensemble.
  const [governs, setGoverns] = useState<boolean | null>(null);
  const [version, setVersion] = useState(0);

  const money = useMemo(() => {
    const format = new Intl.NumberFormat(toIntlTag(locale), { maximumFractionDigits: 2 });
    return (value: number) => `${format.format(value)} XAF`;
  }, [locale]);

  const reload = useCallback(() => setVersion((v) => v + 1), []);

  useEffect(() => {
    let cancelled = false;
    bffGet<VisibleWallet[]>("/api/payments/wallets/visible")
      .then((list) => {
        if (cancelled) return;
        setTills(
          (list ?? [])
            .filter((entry) => entry.scope === "AGENCY" && entry.agencyId)
            .map((entry) => ({
              agencyId: entry.agencyId as string,
              agencyName: entry.agencyName ?? "",
              walletId: entry.wallet?.id ?? null,
              balance: entry.wallet?.balance ?? 0,
            })),
        );
        setFailed(null);
      })
      .catch((error) => {
        if (!cancelled) setFailed(error instanceof Error ? error.message : "");
      });
    return () => {
      cancelled = true;
    };
  }, [version]);

  useEffect(() => {
    let cancelled = false;
    const query = periodQuery(from, to);
    if (selected.length > 0) query.set("agencyIds", selected.join(","));
    query.set("page", String(page));
    query.set("size", String(PAGE_SIZE));
    bffGet<Overview>(`/api/payments/agencies/overview?${query.toString()}`)
      .then((result) => {
        if (cancelled) return;
        setGoverns(true);
        setOverview(result);
      })
      .catch((error) => {
        if (cancelled) return;
        if (error instanceof BffError && error.status === 403) {
          setGoverns(false);
        } else {
          toast.error(error instanceof Error ? error.message : t.agencies.loadError);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [selected, from, to, page, version, t]);

  function toggle(agencyId: string) {
    setPage(0);
    setSelected((current) =>
      current.includes(agencyId)
        ? current.filter((id) => id !== agencyId)
        : [...current, agencyId],
    );
  }

  async function openTill(agencyId: string) {
    try {
      await bffPost(`/api/payments/wallets/agency/${encodeURIComponent(agencyId)}`);
      toast.success(t.agencies.tillOpened);
      reload();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t.agencies.loadError);
    }
  }

  if (failed !== null) {
    return <p role="alert">{failed || t.agencies.loadError}</p>;
  }
  if (tills === null) {
    return <Skeleton className="yypay:h-40 yypay:w-full" />;
  }
  if (tills.length === 0) {
    return <p className="yypay:text-muted-foreground">{t.agencies.noAccess}</p>;
  }

  const focused =
    tills.length === 1
      ? tills[0]
      : selected.length === 1
        ? tills.find((till) => till.agencyId === selected[0])
        : undefined;
  const pages = Math.max(1, Math.ceil((overview?.movementCount ?? 0) / PAGE_SIZE));

  return (
    <div className="yypay:space-y-6">
      {tills.length > 1 ? (
        <fieldset className="yypay:space-y-2">
          <legend className="yypay:text-sm yypay:font-medium yypay:text-foreground">
            {t.agencies.filterTitle}
          </legend>
          <div className="yypay:flex yypay:flex-wrap yypay:gap-2">
            <Button
              size="sm"
              variant={selected.length === 0 ? "default" : "outline"}
              aria-pressed={selected.length === 0}
              onClick={() => {
                setPage(0);
                setSelected([]);
              }}
            >
              {t.agencies.all}
            </Button>
            {tills.map((till) => (
              <Button
                key={till.agencyId}
                size="sm"
                variant={selected.includes(till.agencyId) ? "default" : "outline"}
                aria-pressed={selected.includes(till.agencyId)}
                onClick={() => toggle(till.agencyId)}
              >
                {till.agencyName}
              </Button>
            ))}
          </div>
        </fieldset>
      ) : null}

      {governs && overview ? (
        <>
          <div className="yypay:flex yypay:flex-wrap yypay:gap-4">
            <div className="yypay:space-y-1">
              <Label htmlFor="agencies-from">{t.agencies.from}</Label>
              <Input
                id="agencies-from"
                type="date"
                value={from}
                max={to || undefined}
                onChange={(event) => {
                  setPage(0);
                  setFrom(event.target.value);
                }}
              />
            </div>
            <div className="yypay:space-y-1">
              <Label htmlFor="agencies-to">{t.agencies.to}</Label>
              <Input
                id="agencies-to"
                type="date"
                value={to}
                min={from || undefined}
                onChange={(event) => {
                  setPage(0);
                  setTo(event.target.value);
                }}
              />
            </div>
          </div>

          <dl className="yypay:grid yypay:grid-cols-2 yypay:gap-4 yypay:lg:grid-cols-4">
            {[
              [t.agencies.balance, overview.balance, `${t.agencies.frozen} : ${money(overview.frozen)}`],
              [t.agencies.in, overview.in, null],
              [t.agencies.out, overview.out, `${t.agencies.withdrawn} : ${money(overview.withdrawn)}`],
            ].map(([label, value, note]) => (
              <Card key={label as string} className="yypay:p-4">
                <dt className="yypay:text-sm yypay:text-muted-foreground">{label}</dt>
                <dd className="yypay:text-xl yypay:font-semibold yypay:text-foreground">
                  {money(value as number)}
                </dd>
                {note ? (
                  <dd className="yypay:text-xs yypay:text-muted-foreground">{note}</dd>
                ) : null}
              </Card>
            ))}
          </dl>

          <div className="yypay:overflow-x-auto">
            <table className="yypay:w-full yypay:text-sm">
              <caption className="yypay:sr-only">{t.agencies.tableCaption}</caption>
              <thead>
                <tr className="yypay:border-b yypay:border-border yypay:text-left yypay:text-muted-foreground">
                  <th scope="col" className="yypay:py-2 yypay:pr-4">{t.agencies.agency}</th>
                  <th scope="col" className="yypay:py-2 yypay:pr-4 yypay:text-right">{t.agencies.balance}</th>
                  <th scope="col" className="yypay:py-2 yypay:pr-4 yypay:text-right">{t.agencies.in}</th>
                  <th scope="col" className="yypay:py-2 yypay:text-right">{t.agencies.out}</th>
                </tr>
              </thead>
              <tbody>
                {overview.agencies.map((line) => (
                  <tr key={line.agencyId} className="yypay:border-b yypay:border-border">
                    <th scope="row" className="yypay:py-2 yypay:pr-4 yypay:text-left yypay:font-medium">
                      {line.agencyName}
                    </th>
                    {line.walletId ? (
                      <>
                        <td className="yypay:py-2 yypay:pr-4 yypay:text-right">{money(line.balance)}</td>
                        <td className="yypay:py-2 yypay:pr-4 yypay:text-right">{money(line.in)}</td>
                        <td className="yypay:py-2 yypay:text-right">{money(line.out)}</td>
                      </>
                    ) : (
                      <td colSpan={3} className="yypay:py-2 yypay:text-right">
                        <span className="yypay:mr-3 yypay:text-muted-foreground">{t.agencies.noTill}</span>
                        <Button size="sm" variant="outline" onClick={() => openTill(line.agencyId)}>
                          {t.agencies.openTill}
                        </Button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>{t.agencies.movements}</CardTitle>
            </CardHeader>
            <CardContent className="yypay:space-y-4">
              {overview.movements.length === 0 ? (
                <p className="yypay:text-sm yypay:text-muted-foreground">{t.agencies.noMovements}</p>
              ) : (
                <ul className="yypay:divide-y yypay:divide-border">
                  {overview.movements.map((movement) => (
                    <li
                      key={movement.id}
                      className="yypay:flex yypay:items-center yypay:justify-between yypay:gap-4 yypay:py-3"
                    >
                      <div className="yypay:min-w-0">
                        <p className="yypay:font-medium yypay:text-foreground">
                          {t.agencies.types[movement.type] ?? movement.type} · {movement.agencyName}
                        </p>
                        <p className="yypay:text-xs yypay:text-muted-foreground">
                          {new Date(movement.createdAt).toLocaleString(toIntlTag(locale))}
                        </p>
                      </div>
                      <p className="yypay:whitespace-nowrap yypay:font-semibold">
                        {movement.credit ? "+" : "−"} {money(movement.amount)}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
              {pages > 1 ? (
                <div className="yypay:flex yypay:items-center yypay:justify-between yypay:gap-2">
                  <Button variant="outline" size="sm" disabled={page === 0} onClick={() => setPage(page - 1)}>
                    {t.agencies.previous}
                  </Button>
                  <span className="yypay:text-sm yypay:text-muted-foreground">
                    {t.agencies.page(page + 1, pages)}
                  </span>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page + 1 >= pages}
                    onClick={() => setPage(page + 1)}
                  >
                    {t.agencies.next}
                  </Button>
                </div>
              ) : null}
            </CardContent>
          </Card>
        </>
      ) : null}

      <AgencyWithdrawalRequests
        key={`requests-${version}`}
        canDecide={governs === true}
        names={Object.fromEntries(tills.map((till) => [till.agencyId, till.agencyName]))}
        money={money}
        onDecided={reload}
      />

      {focused ? (
        <AgencyTillPanel
          key={focused.agencyId}
          till={focused}
          money={money}
          version={version}
          onChanged={reload}
        />
      ) : (
        <p className="yypay:text-sm yypay:text-muted-foreground">{t.agencies.selectOne}</p>
      )}
    </div>
  );
}
