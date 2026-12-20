# ATLAS GLOBAL GENESIS 005-A — Agent Operating Interface

Base: `feat/atlas-004-identity-runtime`, commit `76cef3a447a40857d44aef885880b8862310bc7d`.
Read-only interface: `GET /api/agent?action=atlas.capabilities`. Its machine-readable versioned contract is `GET /api/agent?action=atlas.contract`.

| Action | Scope | Parameters |
|---|---|---|
| atlas.capabilities | Public | none |
| atlas.contract | Public | none |
| atlas.discover | Public | q, category, offset, limit |
| atlas.inspect | Public | name (exact normalized name) |
| atlas.gateway | Public | none |
| atlas.core | Public | none |
| atlas.identity | Operator | none |
| atlas.snapshot | Operator | none |
| atlas.runtime | Operator | none |
| atlas.agents | Operator | offset, limit |
| atlas.opportunities | Operator | offset, limit |
| atlas.evidence | Operator | offset, limit |

Public here means no **Atlas** operator session; deployment protection may still apply.
Example (relative to the preview origin): `/api/agent?action=atlas.discover&q=MoltJobs&limit=5`.
Operator actions accept the existing HttpOnly session cookie or an operator bearer JWT. Never put a token in a URL, logs, source, or this document. Existing authentication verifies a confirmed Supabase user and enabled operator. New lists use the same operator JWT and publishable key with RLS, fixed field selects and deterministic ordering. No new database tables, secrets, migrations, service role or external integrations. Pagination is bounded (default 20, max 50; maximum offset 10000), and extra parameters, duplicates and non-GET methods are rejected. Unknown/missing parameters return 400; absent or invalid operator session 401; unauthorized operator 403. Upstream failures are sanitized. Delegated routes maintain Genesis 004's response contracts, not a new wrapper.

Registry records remain editorial candidates. Funding status and opportunity budgets are recorded values, not proof of available escrow. Evidence returns only metadata; settlement amounts and hashes are not exposed by this interface. Existing snapshot returns settlement count only. Registry SHA-1 Git blob: `80d54b9c516f1f49e7c2842703184550b39ae47c` (168 records, 12 categories).

GX Nexus and Core/MCP are not dispatch-connected. Core's existing GET probes distinguish reachability from contract validation; MCP and agent execution remain unhomologated. No mutation, payment, dispatch, background work, credential export or production promotion.

## Validation
`node --test tests/genesis-004.test.cjs tests/genesis-005a.test.cjs`
- 34 local tests (16 inherited, 18 new); upstream network responses are fixtures, not live authenticated reads.
- Live preview validation is separate; positive operator login requires a valid existing operator session.
- Review by an independent reviewer before any merge. No merge is part of 005-A.
