import type { Messages } from "@/i18n/messages/fr";
import type { components } from "@/types/schemas-payment";

type TransactionResponse = components["schemas"]["TransactionResponse"];
type WalletRechargeResponse = components["schemas"]["WalletRechargeResponse"];
type PaymentOrderResponse = components["schemas"]["PaymentOrderResponse"];
type CommercialPlanOrderResponse =
  components["schemas"]["CommercialPlanOrderResponse"];
type ServiceBundleOrderResponse =
  components["schemas"]["ServiceBundleOrderResponse"];

export type PaymentActivitySource =
  | "wallet"
  | "recharge_order"
  | "payment_order"
  | "plan_order"
  | "bundle_order";

export type PaymentActivityItem = {
  id: string;
  source: PaymentActivitySource;
  type: string;
  status: string;
  amount?: number;
  currency?: string;
  reference?: string;
  detail?: string;
  /** Détail traduit à l'affichage (les libellés étaient écrits en français en dur). */
  detailKey?: ActivityDetailKey;
  /** Plan ou pack réglé par débit du portefeuille (sans ordre de paiement mobile money). */
  paidFromWallet?: boolean;
  /**
   * Nom de l'autre partie d'un transfert. Absent sur les mouvements sans contrepartie interne,
   * et sur les transferts antérieurs à la colonne du noyau qui la retient.
   */
  counterpartyName?: string;
  createdAt?: string;
};

type ActivityDetailKey = "rechargeCredited" | "mobileMoney" | "paidFromWallet";

const SUCCESS_STATUSES = new Set([
  "SUCCESS",
  "SUCCESSFUL",
  "COMPLETED",
  "PAID",
  "ACTIVE",
  "RECHARGED",
]);

const PENDING_STATUSES = new Set([
  "PENDING",
  "PENDING_PAYMENT",
  "PROCESSING",
]);

const FAILED_STATUSES = new Set([
  "FAILED",
  "CANCELLED",
  "CANCELED",
  "REJECTED",
  "EXPIRED",
]);

export type ActivityStatusGroup = "success" | "pending" | "failed" | "other";

/**
 * Sens du flux vis-a-vis du wallet. L'API ne porte pas de champ dedie :
 * on le derive de la source, et pour les transactions wallet du type.
 */
export type ActivityDirection = "in" | "out";

const CREDIT_TYPE_HINTS = [
  "CREDIT",
  "RECHARGE",
  "DEPOSIT",
  "REFUND",
  "REMBOURS",
  "TOPUP",
  "TOP_UP",
  "RECEIV",
  "TRANSFER_IN",
  "IN",
];

export function getActivityDirection(item: PaymentActivityItem): ActivityDirection {
  switch (item.source) {
    case "recharge_order":
      return "in";
    case "payment_order":
    case "plan_order":
    case "bundle_order":
      return "out";
    case "wallet": {
      const normalized = item.type?.trim().toUpperCase() ?? "";
      return CREDIT_TYPE_HINTS.some((hint) => normalized.includes(hint))
        ? "in"
        : "out";
    }
    default:
      return "out";
  }
}

/**
 * Sources qui font bouger le solde du portefeuille. Un plan, un pack ou un paiement réglé par la
 * passerelle (mobile money) ne débite pas le portefeuille : le compter donnait un solde net négatif
 * (-800) face à un solde réel de 100. Réglé par le portefeuille (`paidFromWallet`), il compte.
 */
const WALLET_BALANCE_SOURCES = new Set<PaymentActivitySource>(["wallet", "recharge_order"]);

/** Montant compte dans les totaux : les operations reussies qui touchent le solde du portefeuille. */
export function getActivitySignedAmount(item: PaymentActivityItem): number {
  if (
    item.amount == null ||
    !(WALLET_BALANCE_SOURCES.has(item.source) || item.paidFromWallet) ||
    getActivityStatusGroup(item.status) !== "success"
  ) {
    return 0;
  }
  return getActivityDirection(item) === "in" ? item.amount : -item.amount;
}

export function getActivityStatusGroup(status?: string): ActivityStatusGroup {
  const normalized = status?.trim().toUpperCase() ?? "";
  if (SUCCESS_STATUSES.has(normalized)) {
    return "success";
  }
  if (PENDING_STATUSES.has(normalized)) {
    return "pending";
  }
  if (FAILED_STATUSES.has(normalized)) {
    return "failed";
  }
  return "other";
}

export function getActivityStatusVariant(
  status?: string,
): "success" | "secondary" | "destructive" {
  switch (getActivityStatusGroup(status)) {
    case "success":
      return "success";
    case "failed":
      return "destructive";
    default:
      return "secondary";
  }
}

const STATUS_LABEL_KEYS: Record<
  string,
  keyof Messages["transactionList"]["statusLabels"]
> = {
  SUCCESS: "success",
  SUCCESSFUL: "success",
  COMPLETED: "success",
  PAID: "success",
  ACTIVE: "active",
  RECHARGED: "recharged",
  PENDING: "pending",
  PENDING_PAYMENT: "pending",
  PROCESSING: "processing",
  FAILED: "failed",
  CANCELLED: "cancelled",
  CANCELED: "cancelled",
  REJECTED: "rejected",
  EXPIRED: "expired",
};

export function formatActivityStatusLabel(
  status: string | undefined,
  t: Messages,
): string {
  const normalized = status?.trim().toUpperCase() ?? "";
  const key = STATUS_LABEL_KEYS[normalized];
  return key ? t.transactionList.statusLabels[key] : status ?? t.transactionList.statusLabels.unknown;
}

/** "SERVICE_COMPTABLE" -> "Service comptable" : un code technique reste illisible tel quel. */
function humanizeCode(code: string): string {
  const cleaned = code.replace(/[_-]+/g, " ").trim().toLowerCase();
  if (!cleaned) {
    return code;
  }
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

export function formatActivityType(item: PaymentActivityItem, t: Messages): string {
  switch (item.source) {
    case "wallet":
      return humanizeCode(item.type);
    case "recharge_order":
      return t.transactionList.types.rechargeWallet;
    case "payment_order":
      return t.transactionList.types.payment(humanizeCode(item.type));
    case "plan_order":
      return t.transactionList.types.plan(
        humanizeCode(item.type.startsWith("PLAN_") ? item.type.slice(5) : item.type),
      );
    case "bundle_order":
      return t.transactionList.types.bundleServices;
    default: {
      const exhaustive: never = item.source;
      return exhaustive;
    }
  }
}

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Un UUID, éventuellement préfixé (« wallet-recharge:<uuid> »). */
function technicalIdentifier(value: string): string | null {
  const trimmed = value.trim();
  const candidate = trimmed.slice(trimmed.lastIndexOf(":") + 1);
  return UUID_PATTERN.test(candidate) ? candidate : null;
}

function isTechnicalIdentifier(value: string): boolean {
  return technicalIdentifier(value) !== null;
}

/**
 * Détail lisible d'une opération.
 *
 * Un UUID ne veut rien dire pour l'utilisateur, mais il lui faut de quoi désigner une
 * opération auprès du support : on n'affiche donc jamais l'identifiant complet, seulement
 * un préfixe court et stable.
 */
export function formatActivityDetail(item: PaymentActivityItem, t: Messages): string {
  // Qui, d'abord. « Envoyé » seul ne dit pas à qui, et un motif comme « Facture 2026-114 » ne le
  // dit pas davantage ; le motif se range derrière le nom plutôt qu'à sa place.
  const counterparty = item.counterpartyName?.trim();
  if (counterparty) {
    const nomme =
      item.type === "TRANSFER_OUT"
        ? t.transactionList.details.sentTo(counterparty)
        : item.type === "TRANSFER_IN"
          ? t.transactionList.details.receivedFrom(counterparty)
          : null;
    if (nomme) {
      const motif = item.reference?.trim();
      return motif && !isTechnicalIdentifier(motif) ? `${nomme} · ${motif}` : nomme;
    }
  }
  const detail = item.detail?.trim();
  const readable = detail && !isTechnicalIdentifier(detail) ? detail : undefined;
  const label = item.detailKey ? t.transactionList.details[item.detailKey] : undefined;
  if (label || readable) {
    return [label, readable].filter(Boolean).join(" · ");
  }
  const reference = item.reference?.trim();
  if (!reference) {
    return "-";
  }
  const identifier = technicalIdentifier(reference);
  return identifier
    ? t.transactionList.details.reference(identifier.slice(0, 8).toUpperCase())
    : reference;
}

export function formatActivityAmount(
  item: PaymentActivityItem,
  intlTag: string,
): string {
  if (item.amount == null) {
    return "-";
  }
  const formatted = item.amount.toLocaleString(intlTag);
  return item.currency ? `${formatted} ${item.currency}` : formatted;
}

function toTimestamp(value?: string): number {
  if (!value) {
    return 0;
  }
  const time = Date.parse(value);
  return Number.isNaN(time) ? 0 : time;
}

export function sortActivityItems(items: PaymentActivityItem[]): PaymentActivityItem[] {
  return [...items].sort(
    (left, right) => toTimestamp(right.createdAt) - toTimestamp(left.createdAt),
  );
}

/**
 * Références que le noyau donne aux mouvements du portefeuille liés à une commande, et préfixe de
 * l'identifiant de cette commande dans l'historique : crédit d'une recharge
 * (WalletRechargeCheckoutService), débit d'un plan ou d'un pack payé par le portefeuille.
 */
const ORDER_MOVEMENT_REFERENCES: { reference: string; itemPrefix: string }[] = [
  { reference: "wallet-recharge:", itemPrefix: "recharge-" },
  { reference: "commercial-plan:", itemPrefix: "plan-" },
  { reference: "service-bundle:", itemPrefix: "bundle-" },
];

/**
 * Une recharge créditée, ou un plan payé par le portefeuille, apparaît deux fois : la commande et
 * le mouvement du portefeuille. On garde la commande (libellé et devise lisibles) et on retire le
 * mouvement qui la double.
 */
export function withoutDuplicateRechargeCredits(
  items: PaymentActivityItem[],
): PaymentActivityItem[] {
  const itemIds = new Set(items.map((item) => item.id));
  return items.filter((item) => {
    if (item.source !== "wallet") return true;
    const reference = item.reference?.trim() ?? "";
    return !ORDER_MOVEMENT_REFERENCES.some(
      ({ reference: prefix, itemPrefix }) =>
        reference.startsWith(prefix) &&
        itemIds.has(itemPrefix + reference.slice(prefix.length)),
    );
  });
}

export function fromWalletTransaction(
  transaction: TransactionResponse,
  currency?: string,
): PaymentActivityItem | null {
  if (!transaction.id) {
    return null;
  }

  return {
    id: `wallet-tx-${transaction.id}`,
    source: "wallet",
    type: transaction.type ?? "TRANSACTION",
    status: transaction.status ?? "UNKNOWN",
    amount: transaction.amount,
    currency,
    reference: transaction.reference,
    counterpartyName: transaction.counterpartyName ?? undefined,
    createdAt: transaction.createdAt,
  };
}

export function fromWalletRechargeOrder(
  order: WalletRechargeResponse,
): PaymentActivityItem | null {
  if (!order.orderId) {
    return null;
  }

  return {
    id: `recharge-${order.orderId}`,
    source: "recharge_order",
    type: "RECHARGE_WALLET",
    status: order.status ?? "UNKNOWN",
    amount: order.amount,
    currency: order.currency,
    reference: order.providerReference ?? order.paymentOrderId,
    // Jamais l'identifiant technique de la transaction : il ne dit rien à l'utilisateur.
    detailKey: order.transactionId ? "rechargeCredited" : "mobileMoney",
    createdAt: order.createdAt ?? order.updatedAt,
  };
}

export function fromPaymentOrder(
  order: PaymentOrderResponse,
): PaymentActivityItem | null {
  if (!order.id) {
    return null;
  }

  const providerLabel = [order.provider, order.method]
    .filter(Boolean)
    .join(" / ");

  return {
    id: `payment-${order.id}`,
    source: "payment_order",
    type: order.serviceCode ?? "PAYMENT",
    status: order.status ?? "UNKNOWN",
    amount: order.amount,
    currency: order.currency,
    reference: order.providerReference ?? order.id,
    detail: providerLabel || undefined,
    createdAt: order.createdAt ?? order.updatedAt,
  };
}

/** Active sans ordre de paiement : la commande a été réglée par débit du portefeuille. */
function paidFromWallet(order: { paymentOrderId?: string; status?: string }): boolean {
  return !order.paymentOrderId && order.status === "ACTIVE";
}

export function fromCommercialPlanOrder(
  order: CommercialPlanOrderResponse,
  organizationId?: string,
): PaymentActivityItem | null {
  if (!order.id) {
    return null;
  }
  if (organizationId && order.organizationId && order.organizationId !== organizationId) {
    return null;
  }

  const addOns = order.addOnCodes?.length
    ? `Add-ons: ${order.addOnCodes.join(", ")}`
    : undefined;

  return {
    id: `plan-${order.id}`,
    source: "plan_order",
    type: order.planCode ? `PLAN_${order.planCode}` : "PLAN",
    status: order.status ?? "UNKNOWN",
    amount: order.amount,
    currency: order.currency,
    reference: order.paymentOrderId ?? order.id,
    detail: addOns,
    ...(paidFromWallet(order) ? { paidFromWallet: true, detailKey: "paidFromWallet" as const } : {}),
    createdAt: order.createdAt ?? order.updatedAt,
  };
}

export function fromServiceBundleOrder(
  order: ServiceBundleOrderResponse,
  organizationId?: string,
): PaymentActivityItem | null {
  if (!order.id) {
    return null;
  }
  if (organizationId && order.organizationId && order.organizationId !== organizationId) {
    return null;
  }

  return {
    id: `bundle-${order.id}`,
    source: "bundle_order",
    type: "SERVICE_BUNDLE",
    status: order.status ?? "UNKNOWN",
    amount: order.amount,
    currency: order.currency,
    reference: order.paymentOrderId ?? order.id,
    ...(paidFromWallet(order) ? { paidFromWallet: true, detailKey: "paidFromWallet" as const } : {}),
    detail: order.services?.length
      ? order.services.join(", ")
      : undefined,
    createdAt: order.createdAt ?? order.updatedAt,
  };
}

export function unwrapApiList<T>(payload: { data?: T[] } | undefined): T[] {
  return Array.isArray(payload?.data) ? payload.data : [];
}
