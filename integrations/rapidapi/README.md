# Atlas Connect — RapidAPI

A verified RapidAPI marketplace integration for XPeX Data Quality API. The two routes are JSON validation (syntax and limited schema subset) and CSV structural auditing.

**Evidence, 2027-01-02:** the OpenAPI import was confirmed by the provider, and the two POST routes appeared in Studio. The origin Worker was deployed on Cloudflare's Free plan; health returned 200, both unauthenticated POST routes returned 401 after encrypted provider proxy secret was configured. Eleven origin unit tests passed. In the authenticated provider-owned BASIC playground on RapidAPI, JSON validation returned HTTP 200, valid=true and errorCount=0; CSV audit returned HTTP 200, completed=true, qualityPass=true, 2 data rows and zero structural defects (synthetic examples). An additional malformed-quality CSV example returned HTTP 200 and correctly identified one duplicate header, one duplicate row, one uneven row and one empty cell. The API is now published: BASIC 100 calls/month free and PRO US$5/month for 1,000 calls, both hard quota limits, verified on the public pricing page. Independent customers remain unconfirmed. No code or credentials for the private backend are included.

## Reproduction

From this directory run `python -m unittest -v` (synthetic tests; no network) and `python check_data_quality.py` (dry run). After the marketplace host, provider access and a genuinely free hard-limited test plan have been verified, set `XPEX_RAPIDAPI_HOST` and `X_RAPIDAPI_KEY` locally and run `python check_data_quality.py --live` only with explicit approval. This requests two non-sensitive synthetic examples; keys and responses are not logged. No redirects are followed.

## Remaining gates

- Base URL, origin restriction, two positive tests and a negative CSV test confirmed. Continue negative JSON coverage if needed.
- Marketplace publication and plans confirmed; monitor actual users and support.
- Track actual independent usage, not test invocations.

Public listing: https://rapidapi.com/jrsmidia8602/api/xpex-data-quality-api
Pricing: https://rapidapi.com/jrsmidia8602/api/xpex-data-quality-api/pricing
