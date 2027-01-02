# XPeX Actor Lab — proposed JSON Validate

**Stage:** proposal only; no Actor created, published, run or monetized on Apify.

## Candidate

Package the existing XPeX JSON Validate capability as a deterministic Actor for validating user-provided JSON against a supported JSON Schema subset. Start with small synthetic examples, no external fetching, scraping, model calls, payments or third-party data. Reuse the existing product's reviewed validation engine rather than inventing compatibility.

Proposed input: JSON value and JSON schema, with strictly bounded payload size and explicit supported schema rules.
Proposed output: valid boolean, bounded list of validation errors, and a clear engine version. Do not echo sensitive payloads to logs. Review Apify's storage behavior and retention before allowing real data.

## Release gates

1. Identify and audit the exact existing JSON Validate engine and its license.
2. Define input/output schema, deterministic fixtures, edge-case tests and cost limits.
3. Prepare a local Actor package and README. No account or publishing action required for local design.
4. Verify Apify account, free/prepaid usage eligibility, publishing terms and storage/privacy conditions with the owner.
5. Request explicit approval before any hosted build, execution, publication, price selection or payout setup.
6. Measure runtime and platform cost using a bounded approved test; select a pricing model only after a positive unit-economics calculation.

Apify documents pay-per-event monetization, its platform usage and commission. A Creator plan may offer prepaid usage subject to eligibility; it is not automatic and no plan is being activated here. A hosted run can consume credits or generate fees. Publishing requires at least one build/run, input/output schemas and publishing terms.

References: [Publish an Actor](https://docs.apify.com/actors/publishing/publish) · [Monetize Actors](https://docs.apify.com/actors/monetize) · [Apify Store](https://docs.apify.com/actors/store).
