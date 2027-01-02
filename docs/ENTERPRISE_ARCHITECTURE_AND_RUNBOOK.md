# GoArts AI — Enterprise Platform Architecture & Operations Guide

## 1. System Overview
GoArts AI v2.0 is a multi-tenant enterprise SaaS platform for live entertainment booking, milestone escrow governance, generative AI event production, workflow orchestration, document management, and collaboration.

- **Backwards Compatibility:** All existing `/api/*` endpoints and consumer/artist/admin portals continue to work unchanged.
- **Enterprise v1 APIs:** All new enterprise subsystems are cleanly modularized under `/api/v1/*` (`backend/src/modules/*`) and rendered in the sidebar-driven `EnterpriseShell` (`/enterprise/*`).

## 2. Core Enterprise Modules
| Module | Backend Location | Frontend Route | Capabilities |
|---|---|---|---|
| **Core Architecture** | `backend/src/config/*`, `backend/src/core/*` | `frontend/src/design-system/*` | Typed errors, secret-redacting structured logger, correlation IDs, latency metrics, `BaseRepository` |
| **Multi-Tenant Workspaces & RBAC** | `backend/src/modules/orgs/orgs.routes.js` | `/enterprise/workspace` | Organizations, `manager` role, team invites, plan quotas, active session revocation |
| **Workflow & Approvals** | `backend/src/modules/workflows/workflows.routes.js` | `/enterprise/workflows` | Multi-step workflows, task assignment, SLA tracking, approvals & exceptions |
| **Document Vault (DMS)** | `backend/src/modules/documents/documents.routes.js` | `/enterprise/documents` | Authenticated `multer` upload, folders, revision versioning, inline preview, download ACL |
| **Share & Collaboration** | `backend/src/modules/sharing/sharing.routes.js` | `/enterprise/shares`, `/shared/:token` | `viewer`/`editor`/`admin` ACLs, expiring revocable links, Shared With Me/By Me, comments |
| **AI Agent Hub (HITL)** | `backend/src/modules/ai-agents/aiAgents.routes.js` | `/enterprise/ai-hub` | Catalog telemetry, quota checks, execution history, Human-in-the-Loop approval gates |
| **Notifications & SSE** | `backend/src/modules/notifications/notifications.routes.js` | Integrated in Shell & `/enterprise/workspace` | Real-time SSE stream (`/v1/notifications/stream`), preferences, task SLA reminders |
| **Integrations & APIs** | `backend/src/modules/integrations/integrations.routes.js` | `/enterprise/integrations` | Integration registry, HMAC-SHA256 webhooks, scoped API keys, OpenAPI 3.1 spec |
| **Global Search & Export** | `backend/src/modules/search/search.routes.js` | `Ctrl+K` / `Cmd+K` Palette | Cross-entity global search + CSV/JSON exports |
| **System Health & Settings** | `backend/src/modules/system/system.routes.js` | `/enterprise/system` | API avg/p95 latency, error rate, heap memory, logs, admin module toggles |

## 3. Environment Variables & Migrations
- Configure `MONGODB_URI`, `JWT_SECRET`, `FRONTEND_URL`, and `GEMINI_API_KEY` in `backend/.env`.
- Run `cd backend && npm run migrate` to apply enterprise system settings and workspace backfill idempotently.

## 4. Quality Assurance Commands
- **All backend tests:** `cd backend && npm run test:all`
- **Frontend Production Build:** `cd frontend && npm run build`
- **Browser tests (after the build):** `cd e2e && npm test`
- **On GitHub:** every pull request runs all of the above. Merge only when **All tests passed** is green.
