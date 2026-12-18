# Atlas Enterprise Core

Status: design only; no operational integrations claimed.

| Module | Contract |
|---|---|
| Marketplace | Read public registry; search, filter, display descriptions and logos |
| Intelligence | Classify candidates with provenance; no invented verification |
| Radar | Record source, eligibility, funding status and observation date |
| Registry | Stable platform IDs, canonical URLs, categories and provenance |
| Trust | Independent review, evidence references and verification states |
| Connect | Scoped API/MCP adapters, deny by default, no credentials in public repository |
| Command | Authenticated operator UI; server-side authorization; private data isolation |

## Migration gates
Recover exact deployed registry; parse JSON; verify 168 entries and 12 departments; compare stable identifiers and URLs; preserve original snapshot and checksum. Abort on truncation or mismatch. Review existing Supabase policies before any migration. Preview only until independent acceptance. No new paid services.

## Verification states
DISCOVERED, NOT_VERIFIED, VERIFIED, REJECTED. Funding and integration are independent fields. No financial actions or external task execution implied by discovery.
