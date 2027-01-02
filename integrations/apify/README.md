# Agent Atlas × Apify — Read-only Store Connector

**Status:** live public metadata discovery verified on January 2, 2027. This is an independent technical proof, not an official partnership or Apify approval.

## Scope

The connector queries only the public Store metadata endpoint (`GET https://api.apify.com/v2/store`), requesting the documented compact agent response. Requests carry the Atlas attribution header. The connector has no token reader, account configuration, Actor execution route, storage client, billing operation or paid resource. An actual Actor execution is explicitly outside this proof.

- Maximum ten records per request.
- Fixed HTTPS host and path, no redirects.
- Bounded response length and timeout.
- No hidden authentication, retry loop or alternate endpoint.
- Schema validation, duplicate rejection and safe link construction.
- Separate synthetic and live modes, no false success when a request fails.
- Only public queries; never provide customer data or private search terms.

## Reproduce offline (no network)

From the repository root:

```sh
python3 tests/test_apify_connector.py
python3 integrations/apify/catalog.py
```

The default command uses a clearly labeled synthetic fixture. Its examples are not real Store listings.

## Optional explicitly requested public lookup

```sh
python3 integrations/apify/catalog.py --live --limit 3 --username apify
```

The successful live observation is recorded in [evidence/live-readonly-20270102.json](evidence/live-readonly-20270102.json): HTTP 200; 3 public Actor records returned, total 121 for the specified publisher filter on that date. No Actor was run. The response hash records the observed raw payload; the repository includes the normalized public result, not the entire provider response. Results and availability can change.

## Official references

- [Apify Store API](https://docs.apify.com/api/v2/store-get)
- [Integration guide](https://docs.apify.com/integrations/integrate)
- [Apify MCP server source](https://github.com/apify/apify-mcp-server)
- [Integration-ready Actors](https://docs.apify.com/integrations/integrate)

## Next gate

Review the technical proof with Apify's official integration contact (integrations@apify.com) only after authorization. Do not use issues or pull requests in third-party repos as advertisements. Any actual upstream contribution must solve a documented technical problem.

For a later paid XPeX Actor, the suggested first candidate is JSON Validate. See [Actor roadmap](../../docs/apify-actor-roadmap.md).
