# 06 · API and Integration Design

## 1. Principles

1. One GraphQL contract for web, mobile and integrations; REST only for binary
   streams (files, PDFs).
2. Schema is composed from module fragments; resolvers are typed (codegen).
3. Mutations are intent-named (`approvePurchaseOrder`, not `updatePurchaseOrder`).
4. Every mutation validates, authorizes, runs in a transaction where needed, writes
   activity/audit, and returns an explicit payload.
5. Lists are paginated; no unbounded query.
6. Retries are safe: idempotency keys and optimistic concurrency.
7. Errors are structured and stable; clients translate them.
8. Deprecation is additive-first and documented.

## 2. Schema organization

```
construction-api/src/graphql/
  schema.ts            composes module fragments
  modules/
    identity.graphql
    admin.graphql
    crm.graphql
    contracts.graphql
    projects.graphql
    estimating.graphql
    costing.graphql
    procurement.graphql
    inventory.graphql
    site.graphql
    workforce.graphql
    subcontracts.graphql
    equipment.graphql
    finance.graphql
    quality.graphql
    hse.graphql
    documents.graphql
    collaboration.graphql
    reporting.graphql
    platform.graphql
```

Shared scalars: `DateTime` (ISO 8601), `Date` (YYYY-MM-DD), `Decimal` (string),
`JSON`, `Upload` (REST only), `UUID`.

### Authentication transport (POD-18)

- **Web:** the API sets HttpOnly `Secure` `SameSite=Lax` cookies on login/refresh and
  reads them in the GraphQL context. State-changing requests must send
  `X-CSRF-Token` matching the readable `csrf` cookie and an allowed `Origin`.
- **Mobile/integrations:** `Authorization: Bearer <access>` with the refresh token in
  the request body of `refreshSession` (secure storage on the device).
- The context accepts either, never both; the cookie path has no CSRF exemption.
- CORS allows credentials only with an exact allowed origin (never `*`); the web
  client sends `credentials: 'include'`.
- Web refresh reads the refresh cookie (no token in the body); mobile sends the
  refresh token explicitly.
- `logout` clears cookies and revokes the refresh row.

## 3. Conventions

### Naming

- Types: `PascalCase`; fields `camelCase`; enums `SCREAMING_SNAKE`.
- Connections: `PurchaseOrderConnection`, edge `PurchaseOrderEdge`.
- Inputs: `CreatePurchaseOrderInput`, `ApprovePurchaseOrderInput`.
- Payloads: `CreatePurchaseOrderPayload { purchaseOrder, errors }`.
- Errors: `FieldError { field, code, message }`.

### Pagination, filtering, sorting

```graphql
type PurchaseOrderConnection {
  edges: [PurchaseOrderEdge!]!
  pageInfo: PageInfo!
  totalCount: Int!
}
type PageInfo { hasNextPage: Boolean!, endCursor: String }
```

- Cursor pagination on `(createdAt, id)` or an indexed business key; `first` (default
  25, max 100), `after`.
- Filters are explicit input types per module (`PurchaseOrderFilter`), never raw JSON.
- Sorting limited to indexed fields via an enum.

### Mutations

```graphql
input IssueStockInput {
  warehouseId: ID!
  itemId: ID!
  quantity: Decimal!
  projectId: ID
  costCodeId: ID
  sourceType: String
  sourceId: ID
  note: String
  clientMutationId: String!
  idempotencyKey: String
}

type IssueStockPayload {
  movement: StockMovement
  balance: StockBalance
  errors: [FieldError!]!
}

type Mutation {
  issueStock(input: IssueStockInput!): IssueStockPayload!
  postJournalEntry(input: PostJournalEntryInput!): PostJournalEntryPayload!
  approveRequest(input: ApproveRequestInput!): ApproveRequestPayload!
}
```

Rules:

- `clientMutationId` is required for mobile/offline; `idempotencyKey` is accepted on
  money/stock writes.
- Payload errors are field-level; authorization failures are GraphQL errors with
  `FORBIDDEN`.
- Deletes are rare; most entities have `archiveX` mutations. Financial and stock
  records are never deleted.

### Optimistic concurrency

Editable documents expose `version: Int!`; updates require `expectedVersion` and fail
with `CONFLICT` if another user changed them.

### Error codes

| Code | Meaning |
|------|---------|
| `BAD_REQUEST` | validation or business rule |
| `UNAUTHENTICATED` | missing/expired token |
| `FORBIDDEN` | authenticated but not allowed |
| `NOT_FOUND` | missing or not visible (same answer) |
| `CONFLICT` | version/idempotency/duplicate |
| `RATE_LIMITED` | too many attempts |
| `PERIOD_LOCKED` | accounting period closed |
| `STOCK_INSUFFICIENT` | requested issue/transfer exceeds the available balance |
| `STOCK_HELD` | operation needs approval or a pending count |
| `TAX_RULE_NOT_FOUND` | no published tax version for the date |
| `LEGAL_ENTITY_FORBIDDEN` | caller cannot access that legal entity |
| `INTERNAL_SERVER_ERROR` | masked unexpected error |

Production masks unexpected messages (`index.ts` already does this).

## 4. Cross-cutting API concerns

| Concern | Design |
|---------|--------|
| Authorization | `requirePermission(ctx, action, subject)` in every resolver |
| Tenant | `companyId` from context only; RLS transaction |
| Approvals | Mutations that submit/approve call the approval engine, never set status directly |
| Audit | `col_activity_event` for business actions, `AuditLog` for platform |
| Sequences | `nextNumber(tx, companyId, key, year)` inside the write transaction |
| Money | Decimal string; validation > 0 where required; currency required |
| Dates | ISO strings; business dates validated |
| Files | REST upload returns a `StoredFile` reference (`fileId`/key); document mutations validate ownership |
| Notifications | Domain event → outbox; never inline push in a mutation |
| Transactions | One service transaction per command; external I/O (mail, push, S3) after commit |
| Caching | Company-scoped keys; cache invalidated by domain events |
| Observability | Request ID, tenant ID, operation name, duration, error code in logs |

## 5. Representative module schemas

### Finance

```graphql
type JournalEntry {
  id: ID!
  number: String!
  date: Date!
  period: AccountingPeriod!
  description: String
  status: JournalStatus!
  currency: Currency!
  exchangeRate: Decimal!
  totalDebit: Decimal!
  totalCredit: Decimal!
  lines: [JournalLine!]!
  source: JournalSource
  reversalOf: JournalEntry
  reversedBy: JournalEntry
  postedAt: DateTime
  postedBy: User
}

input PostJournalEntryInput {
  date: Date!
  description: String
  lines: [JournalLineInput!]!
  sourceType: String
  sourceId: ID
  idempotencyKey: String
}

type Query {
  trialBalance(periodId: ID!, branchId: ID): TrialBalance!
  incomeStatement(periodId: ID!, projectId: ID): IncomeStatement!
  balanceSheet(periodId: ID!): BalanceSheet!
  cashFlow(periodId: ID!): CashFlowStatement!
  projectProfitability(projectId: ID!, periodId: ID): ProfitabilityReport!
}
```

### Inventory

```graphql
type StockMovement {
  id: ID!
  type: StockMovementType!
  warehouse: Warehouse!
  item: StockItem!
  quantity: Decimal!
  unitCost: Decimal!
  value: Decimal!
  project: Project
  occurredAt: DateTime!
  sourceType: String
  sourceId: ID
  createdBy: User!
}

type Query {
  stockBalances(filter: StockFilter!, first: Int, after: String): StockBalanceConnection!
  stockMovements(warehouseId: ID, itemId: ID, first: Int, after: String): StockMovementConnection!
}

type Mutation {
  receiveStock(input: ReceiveStockInput!): ReceiveStockPayload!
  issueStock(input: IssueStockInput!): IssueStockPayload!
  transferStock(input: TransferStockInput!): TransferStockPayload!
  adjustStock(input: AdjustStockInput!): AdjustStockPayload!
}
```

Every stock mutation is executed online on the server: it locks the balance, checks
availability, valuation and approval, and returns the authoritative movement and
balance. There is **no offline posting mutation**: the mobile app stores drafts locally
and submits them later with an idempotency key (POD-06, ADR-128). A rejected draft
returns `STOCK_INSUFFICIENT` or `STOCK_HELD` with a human-readable message, and the
client shows it as pending/hold, never as a balance.

### Tax and compliance

```graphql
type TaxProfile {
  id: ID!
  legalEntity: LegalEntity!
  jurisdiction: String!
  pack: TaxRulePack
  registrations: [TaxRegistration!]!
}
type TaxCodeVersion {
  id: ID!
  code: String!
  rate: Decimal!
  effectiveFrom: Date!
  effectiveTo: Date
  legalReference: String
}

type Query {
  taxProfile(legalEntityId: ID!): TaxProfile!
  applicableTaxCodes(jurisdiction: String!, onDate: Date!): [TaxCodeVersion!]!
  complianceRules(jurisdiction: String!, projectId: ID): [ComplianceRule!]!
  complianceEvidence(legalEntityId: ID!, status: ComplianceStatus): [ComplianceEvidence!]!
}
type Mutation {
  updateTaxProfile(input: UpdateTaxProfileInput!): TaxProfile!
  recordComplianceEvidence(input: RecordComplianceEvidenceInput!): ComplianceEvidence!
  reviewComplianceRule(input: ReviewComplianceRuleInput!): ComplianceRule!
  # platform (super admin only)
  publishTaxRulePack(input: PublishTaxRulePackInput!): TaxRulePack!
}
```

Legal content is published by the platform and read by tenants; companies never
change a rate. Unverified rules carry `reviewStatus: LEGAL_REVIEW_REQUIRED`.

### Approvals

```graphql
type ApprovalRequest {
  id: ID!
  entityType: String!
  entityId: ID!
  status: ApprovalStatus!
  amount: Decimal
  currency: Currency
  steps: [ApprovalStep!]!
  actions: [ApprovalAction!]!
}
type Mutation {
  submitForApproval(input: SubmitForApprovalInput!): ApprovalRequest!
  decideApproval(input: DecideApprovalInput!): ApprovalRequest!
  cancelApproval(input: CancelApprovalInput!): ApprovalRequest!
}
```

## 6. File API (REST)

| Method | Path | Purpose |
|--------|------|---------|
| POST | `/files/upload` | multipart `file`, `kind`, `projectId` (or `ownerType/ownerId`); returns `{ fileId, key, contentType, sizeBytes, checksum }` |
| GET | `/files/:fileId` | authenticated download with owner-based ACL; `Content-Disposition: inline/attachment` by type |
| DELETE | `/files/:fileId` | only the uploader before it is linked, or an admin via retention |

Rules: magic-byte validation, per-kind size limit enforced before buffering, malware
scan option, no public URLs, `nosniff`, private cache. Signed short-lived URLs may be
added for large media.

## 7. Reporting endpoints

- GraphQL queries for interactive reports (paginated, filtered).
- REST `/reports/:templateCode.:format` (`pdf`, `xlsx`, `csv`) for exports, streamed and
  rate-limited (the existing PDF route is the pattern).
- Scheduled reports are generated by the worker and emailed/stored from a template.

## 8. Real-time

- GraphQL subscriptions over WebSocket for notifications and approval updates
  (optional; polling is the fallback).
- Subscription topics are tenant-scoped; authorization is checked when subscribing.
- Mobile uses FCM for background delivery.

## 9. Webhooks and integrations

| Integration | Direction | Design | Status |
|-------------|-----------|--------|--------|
| Email (SMTP) | out | existing nodemailer adapter; templates per event | Exists |
| SMS | out | adapter interface; provider decision (OD-03) | To build |
| Push (FCM) | out | existing firebase-admin push | Exists |
| Google Sign-In | in | existing `loginWithGoogle` | Exists |
| Mobile money | both | M-Pesa/Tigo/Airtel/HaloPesa adapters, payment intent, callback, reconciliation against `fin_mobile_money_*` | Later (POD-15) |
| Bank statement import | in | CSV/OFX upload → `fin_bank_statement_line` | Phase 2 |
| Tax rule packs | internal | Platform publishes versions; tenants resolve by date | Phase 1 |
| E-signature | both | internal evidence first; external provider later | Decision OD-09 |
| Accounting export | out | XLSX/CSV journal & statements | Phase 2 |
| Webhooks | out | HMAC-signed events from the outbox, retry, delivery log | Phase 3+ |
| BI export | out | read replica / scheduled CSV / warehouse | Phase 7 |

### Webhook contract

```
POST https://customer.example/hooks/reef
X-Reef-Event: purchase_order.approved
X-Reef-Delivery: <uuid>
X-Reef-Timestamp: 1765900000
X-Reef-Signature: v1=<HMAC-SHA256(timestamp + "." + body)>
```

Payload: `{ id, event, occurredAt, companyId, data }`. Retries with exponential
backoff (5 attempts), delivery log, endpoint management UI, replay from the log.
Consumers must verify the signature and reject timestamps older than 5 minutes.

## 10. Versioning and compatibility

- Additive fields and types are non-breaking.
- Removing/renaming: deprecate (`@deprecated(reason: "use X")`) for one release, keep
  the field working, then remove after the client migration window.
- Mobile enforces a minimum supported version; the API can return
  `UPGRADE_REQUIRED` in the payload.
- Persisted queries optional in production.

## 11. Performance

- DataLoader per request for user, project, client, item, account and counts.
- A single query per list plus batched relation loads.
- Keyset pagination; indexes from the DB blueprint.
- Query cost limit; depth limit 8-10.
- Expensive reports and exports go through the worker.
- Cached reference data (currencies, chart of accounts) per company with invalidation.

## 12. API testing

- Schema snapshot and codegen compile.
- Resolver unit tests with mocked services.
- Integration tests against a disposable Postgres with tenant isolation, permission
  matrix, idempotency and optimistic concurrency.
- Contract tests for web/mobile generated clients.
- File ACL tests per role.
- Webhook signing and retry tests with a fake receiver.
