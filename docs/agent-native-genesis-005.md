# Agent Atlas — Genesis 005 agent interface
Preview-only, read-only. No new database, runtime, service or financial permission.

## Client discovery
GET /api/agent?op=manifest returns the versioned capability contract.
GET /api/agent?op=catalog&q=MoltJobs returns editorial candidates from the original registry, not live funding.
GET /api/agent?op=core and op=status use the existing live gateway.
GET /api/agent?op=identity, op=database and op=runtime require the existing verified operator session or a valid Supabase access token in Authorization: Bearer. Do not store or log tokens; do not copy cookies across origins. Never use service-role credentials. This is not a separate machine identity.

## Nexus and MCP
Nexus may implement a fixed-origin HTTPS client against the preview URL and the operations above. No arbitrary URL proxy, no mutation, no dispatch. A future MCP adapter should map read-only tools to these operations using the same authorization boundary; no MCP server or handshake is certified here. A dedicated least-privilege machine identity and authenticated Nexus handshake remain gates before autonomous execution. Core reports its own database/model router configuration; do not infer readiness from HTTP alone.

## Acceptance
Registry SHA 80d54b9c516f1f49e7c2842703184550b39ae47c; 168 entries / 12 categories. Run node --test tests/genesis-005.test.cjs. Test deployed manifest, catalog, protected operations and live core. Operator must log in directly in the preview to certify the real authenticated session. No production merge or changes.
