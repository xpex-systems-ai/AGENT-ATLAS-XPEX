# Atlas Connect — RapidAPI

A private integration candidate connecting XPeX Data Quality API to the RapidAPI marketplace. The two routes are JSON validation (syntax and limited schema subset) and CSV structural auditing.

**Evidence, 2027-01-02:** the OpenAPI import was confirmed by the provider, and the two POST routes appeared in Studio. The origin Worker was deployed on Cloudflare's Free plan; health returned 200, both unauthenticated POST routes returned 401 after encrypted provider proxy secret was configured. Eleven origin unit tests passed. In the authenticated provider-owned BASIC playground on RapidAPI, JSON validation returned HTTP 200, valid=true and errorCount=0; CSV audit returned HTTP 200, completed=true, qualityPass=true, 2 data rows and zero structural defects (synthetic examples). Public marketplace access, pricing and independent customers remain unconfirmed. No code or credentials for the private backend are included.

## Reproduction

From this directory run `python -m unittest -v` (synthetic tests; no network) and `python check_data_quality.py` (dry run). After the marketplace host, provider access and a genuinely free hard-limited test plan have been verified, set `XPEX_RAPIDAPI_HOST` and `X_RAPIDAPI_KEY` locally and run `python check_data_quality.py --live` only with explicit approval. This requests two non-sensitive synthetic examples; keys and responses are not logged. No redirects are followed.

## Remaining gates

- Base URL and origin restriction confirmed; both positive synthetic calls through RapidAPI passed. Extend real negative-case coverage before commercial release.
- Confirm marketplace plans and eligibility before public listing.
- Track actual independent usage, not test invocations.
