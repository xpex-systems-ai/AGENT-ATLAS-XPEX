# Atlas Connect — RapidAPI

A private integration candidate connecting XPeX Data Quality API to the RapidAPI marketplace. The two routes are JSON validation (syntax and limited schema subset) and CSV structural auditing.

**Evidence, 2027-01-02:** the OpenAPI import was confirmed by the provider, and the two POST routes appeared in Studio. The origin Worker was deployed on Cloudflare's Free plan; its official HTTP test returned 200 for health and 503 for both POST routes with the gateway secret unconfigured. Eleven origin unit tests passed. Public marketplace access, gateway-authenticated execution, pricing and independent customers are not confirmed. No code or credentials for the private backend are included.

## Reproduction

From this directory run `python -m unittest -v` (synthetic tests; no network) and `python check_data_quality.py` (dry run). After the marketplace host, provider access and a genuinely free hard-limited test plan have been verified, set `XPEX_RAPIDAPI_HOST` and `X_RAPIDAPI_KEY` locally and run `python check_data_quality.py --live` only with explicit approval. This requests two non-sensitive synthetic examples; keys and responses are not logged. No redirects are followed.

## Remaining gates

- Confirm base URL saved and origin restriction via the official provider proxy secret.
- Validate both successful calls through RapidAPI and unauthorized direct calls.
- Confirm marketplace plans and eligibility before public listing.
- Track actual independent usage, not test invocations.
