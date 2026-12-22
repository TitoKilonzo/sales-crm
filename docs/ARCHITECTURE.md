# Architecture and engineering notes

## Trust boundaries
The browser is untrusted. The API derives the active organization from a signed access token created after membership verification. Never accept organization_id from request bodies as authorization context.

## Tenant isolation
All tenant-owned Drizzle queries include organization_id predicates. PostgreSQL RLS policies are not installed in this release. Before public production launch, add explicit policies and ensure each request runs in a transaction that sets a transaction-local tenant ID, then verify cross-tenant isolation with adversarial tests.

## Financial correctness
Money is stored as PostgreSQL NUMERIC and currency as ISO 4217. Each commercial document should snapshot exchange rate, tax and line item values when the quotation/order/invoice modules are implemented.

## Security backlog
- Persist hashed refresh-token families and implement server-side revocation/reuse detection.
- Add MFA, verified email and password reset.
- Add invitation token persistence and expiry.
- Add RLS policies and cross-tenant penetration tests.
- Add idempotency keys to financial write endpoints.
- Add immutable payment ledger and refund/reversal entities.
- Add audit coverage for every privileged action.
- Add structured logs, metrics, tracing and alerting.
- Integrate managed Redis/BullMQ and an outbox pattern for reliable event dispatch.

## Scalability
Use indexes for tenant ID plus common filters, bounded pagination, pool sizing, query-plan review, request timeouts, rate limiting, and background processing for slow work. Avoid N+1 queries in reporting and pipeline views.
