# Sales CRM

A multi-tenant sales CRM foundation built with React, TypeScript, Express, PostgreSQL and Drizzle ORM.

## Implemented in this release

- Organization registration and login
- Password hashing, short-lived access JWTs and signed refresh JWTs
- Organization membership and role-based permissions
- Tenant-scoped leads, accounts, contacts, opportunities and activities
- Dashboard metrics backed by PostgreSQL
- Search, filters and bounded pagination for CRM lists
- Lead conversion to account/contact/opportunity in a database transaction
- Configurable sales pipelines and stages
- Responsive CRM interface with real API integration
- Audit events for core write operations
- Docker Compose for local PostgreSQL
- API unit tests and health endpoint

## Architecture

- `apps/web`: React + Vite + TypeScript + Tailwind
- `apps/api`: Express + Drizzle + PostgreSQL
- One shared PostgreSQL schema with mandatory `organization_id` tenant ownership.
- Every tenant-owned API query scopes by the authenticated organization.
- Modular monolith; background workers, billing, external email and AI provider integrations are extension points, not falsely represented as complete features.

## Requirements

- Node.js 20+
- npm 10+
- Docker (for local PostgreSQL) or a PostgreSQL 15+ database

## Local setup

1. Copy `apps/api/.env.example` to `apps/api/.env`.
2. Copy `apps/web/.env.example` to `apps/web/.env`.
3. Start PostgreSQL: `docker compose up -d`.
4. Install dependencies: `npm install`.
5. Generate migrations: `npm run db:generate`.
6. Apply migrations: `npm run db:migrate`.
7. Start the application: `npm run dev`.

Frontend: `http://localhost:5173`  
API: `http://localhost:4000`  
Health: `http://localhost:4000/api/v1/health`

## First use

Register an organization from the sign-up screen. The first user becomes the organization owner. Sign in and add leads, accounts, contacts, opportunities and activities.

## Environment variables

See `apps/api/.env.example` and `apps/web/.env.example`. Generate strong random secrets for `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET`. Never commit `.env` files.

## Production deployment

### PostgreSQL
Provision managed PostgreSQL. Use a dedicated application role with only required privileges. Keep backups and test restores.

### Render API
Create a Web Service from the repository:
- Root directory: repository root
- Build command: `npm install && npm run build -w @sales-crm/api`
- Start command: `npm run start -w @sales-crm/api`
- Add all API environment variables.
- Set `NODE_ENV=production`, `DATABASE_URL`, `CORS_ORIGINS`, and strong JWT secrets.

For migrations, run `npm run db:migrate -w @sales-crm/api` as a controlled release/pre-deploy command. Do not run schema generation in production.

### Vercel frontend
- Root directory: repository root
- Framework: Vite
- Build command: `npm run build -w @sales-crm/web`
- Output directory: `apps/web/dist`
- Environment: `VITE_API_URL=https://your-api-domain.example/api/v1`

### Important production hardening
Before public launch, configure TLS, managed Redis and a worker for asynchronous jobs, email delivery, object storage, AI provider credentials, rate-limit monitoring, database backup/restore, dependency scanning, load testing, and an external error-tracking service. Install and verify PostgreSQL RLS policies and run cross-tenant penetration tests before public launch. The current release uses application-level tenant scoping; database-enforced RLS is not yet installed.

## API overview

- `POST /api/v1/auth/register`
- `POST /api/v1/auth/login`
- `POST /api/v1/auth/refresh`
- `POST /api/v1/auth/logout`
- `GET /api/v1/auth/me`
- `GET|POST /api/v1/leads`
- `PATCH|DELETE /api/v1/leads/:id`
- `POST /api/v1/leads/:id/convert`
- `GET|POST /api/v1/accounts`
- `GET|POST /api/v1/contacts`
- `GET|POST /api/v1/opportunities`
- `PATCH /api/v1/opportunities/:id`
- `GET|POST /api/v1/activities`
- `GET /api/v1/dashboard`
- `GET /api/v1/pipelines`

All list endpoints accept `page`, `limit`, and `q` where applicable. `limit` is capped at 100.

## Known boundaries

This is a functional first release foundation, not a claim that every item in the full SaaS blueprint is already shipped. Subscription billing, payment gateway integrations, automated email delivery, advanced workflow automation, AI provider execution, file storage and production worker queues are intentionally left for subsequent verified milestones.
