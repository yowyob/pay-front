# Payment Core

Cette documentation décrit l'encaissement par `payment-core`. L'achat de services à l'unité
(`service-pricing`, `service-bundles`) n'existe plus : une organisation souscrit au plan d'une
application, voir `docs/PLANS-ET-DROITS.md` du noyau.

Base URL production :

```text
https://kernel-core.yowyob.com/kernel-api
```

## Authentification serveur-à-serveur

Les APIs applicatives s'appellent avec une ClientApplication Kernel :

```http
X-Client-Id: <client-id>
X-Api-Key: <api-key>
X-Tenant-Id: <tenant-id>
Content-Type: application/json
```

`PAYMENT` n'est plus un service allouable : une app authentifiée peut utiliser `payment-core` sans recevoir le service `PAYMENT` dans ses `allowedServices`.

## Paiement générique

### Initier un paiement

```http
POST /api/payments/orders
```

Body :

```json
{
  "clientId": "business-core",
  "serviceCode": "ORDER",
  "idempotencyKey": "order-123",
  "amount": 100,
  "currency": "XAF",
  "provider": "MYCOOLPAY",
  "method": "MOBILE_MONEY",
  "payerReference": "+237690295069",
  "description": "Paiement commande #123",
  "callbackUrl": "https://mon-backend.example.com/payments/callback"
}
```

Champs :

- `clientId` : facultatif et conservé pour compatibilité. L’identité réelle vient toujours de `X-Client-Id` ; une valeur différente est rejetée (`400`).
- `serviceCode` : usage métier libre (`ORDER`, `SERVICE_BUNDLE`, `SUBSCRIPTION`, etc.).
- `idempotencyKey` : clé unique métier. Un rejeu strictement identique retourne le même encaissement ; réutiliser la clé avec des paramètres différents est rejeté (`400`).
- `amount` : montant validé côté serveur appelant. Ne jamais prendre ce montant directement du front.
- `currency` : `XAF`, `EUR`, etc.
- `provider` : `MYCOOLPAY` ou `STRIPE`.
- `method` : `MOBILE_MONEY` ou `CARD`.
- `payerReference` : numéro mobile money, email ou référence payeur selon provider.
- `callbackUrl` : webhook public optionnel. Les adresses locales et privées sont rejetées pour empêcher les SSRF.

Réponse :

```json
{
  "success": true,
  "data": {
    "id": "payment-order-uuid",
    "status": "PENDING",
    "providerReference": "provider-ref",
    "redirectUrl": "https://my-coolpay.com/payment/checkout/provider-ref"
  }
}
```

### Lire un paiement

```http
GET /api/payments/orders/{id}
```

### Rafraîchir le statut fournisseur

```http
POST /api/payments/orders/{id}/refresh
```

### Historique

```http
GET /api/payments/orders?limit=50
```

### Callback fournisseur

Route générique :

```http
POST /api/payments/orders/callbacks/{provider}
```

`provider` vaut `MYCOOLPAY` ou `STRIPE`.

Pour MyCoolPay, body attendu :

```json
{
  "transaction_ref": "provider-ref",
  "transaction_status": "SUCCESS"
}
```

Le statut annoncé par MyCoolPay n’est jamais considéré comme une preuve : le Kernel le relit depuis l’API du fournisseur. Stripe exige `Stripe-Signature`, vérifiée avec `STRIPE_WEBHOOK_SECRET`, avec une tolérance anti-rejeu de cinq minutes.

Route dédiée MyCoolPay utilisable dans la console fournisseur :

```http
POST /yowyob-pay/api/v1/coolpay/callback
```

Statuts MyCoolPay reconnus :

- succès : `SUCCESS`, `SUCCESSFUL`, `COMPLETED`, `PAID` ;
- échec : `FAILED`, `CANCELED`, `CANCELLED`, `REJECTED` ;
- autre : reste `PENDING`.

## Usage hors Kernel

Une application externe doit :

1. obtenir une ClientApplication (`clientId` + `apiKey`) ;
2. envoyer `X-Client-Id`, `X-Api-Key`, `X-Tenant-Id` ;
3. appeler les APIs payment génériques.

## Recharge sécurisée d'un wallet

La route HTTP de recharge ne doit pas créditer un wallet directement. Elle lance maintenant un paiement externe via MyCoolPay ou Stripe. Le solde du wallet n'est augmenté qu'après confirmation provider `SUCCESS`.

### Créer ou récupérer le wallet

```http
POST /api/payments/wallets
```

### Initier la recharge provider

```http
POST /api/payments/wallets/{walletId}/recharge
```

Exemple MyCoolPay :

```json
{
  "amount": 1000,
  "currency": "XAF",
  "clientId": "business-core",
  "provider": "MYCOOLPAY",
  "method": "MOBILE_MONEY",
  "payerReference": "+237690295069",
  "idempotencyKey": "wallet-id-recharge-2026-07-17-001"
}
```

Réponse :

```json
{
  "success": true,
  "data": {
    "orderId": "wallet-recharge-order-uuid",
    "walletId": "wallet-uuid",
    "paymentOrderId": "payment-order-uuid",
    "transactionId": null,
    "status": "PENDING_PAYMENT",
    "amount": 1000,
    "currency": "XAF",
    "redirectUrl": "https://my-coolpay.com/payment/checkout/provider-ref",
    "providerReference": "provider-ref"
  }
}
```

### Rafraîchir et créditer le wallet

```http
POST /api/payments/wallets/recharge-orders/{orderId}/refresh
```

Si le provider confirme `SUCCESS`, le Kernel :

1. crée une transaction interne `RECHARGE` ;
2. crédite le wallet ;
3. stocke le `transactionId` dans `payment_core.wallet_recharge_order` ;
4. passe l'ordre à `RECHARGED`.

Les refresh suivants ne recréditent pas le wallet : l'ordre final `RECHARGED` est retourné tel quel.

### Lire l'historique

```http
GET /api/payments/wallets/recharge-orders/{orderId}
GET /api/payments/wallets/{walletId}/recharge-orders?limit=50
```

L'ancienne opération interne `PaymentUseCase.recharge(...)` existe toujours pour les services backend contrôlés, mais elle ne doit pas être exposée aux clients comme crédit direct.

## Garanties et erreurs

- Toutes les lectures d’ordres sont isolées par `tenantId` ; connaître un UUID d’un autre tenant ne donne aucun accès.
- Le `clientId` effectif est celui de la ClientApplication authentifiée, jamais celui choisi dans le JSON.
- Les opérations wallet écrivent le solde et le journal dans une même transaction.
- Le wallet utilise un verrou optimiste : un conflit concurrent renvoie `409 PAYMENT_CONCURRENT_UPDATE` et doit être rejoué avec la même clé d’idempotence.
- Un paiement final ne peut pas régresser vers un autre statut final ou vers `PENDING`.
- Un callback invalide est ignoré et ne modifie aucune donnée.

Codes d’erreur principaux :

| HTTP | Code | Signification |
|---:|---|---|
| 400 | `PAYMENT_INVALID_REQUEST` | Corps invalide, `clientId` incohérent ou clé d’idempotence réutilisée autrement |
| 404 | `PAYMENT_WALLET_NOT_FOUND` | Wallet absent dans le tenant courant |
| 409 | `PAYMENT_CONCURRENT_UPDATE` | Mise à jour concurrente ; rejouer de façon idempotente |
| 422 | `PAYMENT_INSUFFICIENT_BALANCE` | Solde insuffisant |

## Configuration production obligatoire

```text
payment.stripe.secret-key        <- STRIPE_SECRET_KEY
payment.stripe.webhook-secret    <- STRIPE_WEBHOOK_SECRET
payment.mycoolpay.public-key     <- clé publique MyCoolPay
```

Sans secret webhook Stripe, ses callbacks échouent volontairement de manière fermée. Les montants Stripe respectent les unités mineures des devises ; `XAF` est traité comme devise sans décimales.
