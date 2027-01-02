# XPeX Data Quality Gate | n8n

**Atlas Connect 003 — workflow template candidate.** Validate machine-readable JSON and inspect CSV structure before sending data to an automation, AI agent or CRM.

This template uses the published [XPeX Data Quality API](https://rapidapi.com/jrsmidia8602/api/xpex-data-quality-api) through its official RapidAPI gateway. It has a manual trigger, two synthetic examples, bounded request preparation, the built-in HTTP Request node and a concise quality-gate report. It does not scrape, write to an external system, store secrets, use an AI service, schedule a workflow or publish content.

## Quick start

1. Download `workflow.json` and import it into your n8n editor (Workflow menu → Import JSON).
2. Review the API's [pricing and limits](https://rapidapi.com/jrsmidia8602/api/xpex-data-quality-api/pricing). The active BASIC tier allows 100 requests per month with a hard limit; PRO is $5/month for 1,000 requests with a hard limit. RapidAPI's own bandwidth policy may apply; no paid plan is needed for the synthetic demonstration when within the free quota.
3. Create an **HTTP Header Auth** credential in your own n8n: header name `X-RapidAPI-Key`, value your own API key. Select this credential in the **XPeX Data Quality API** node. Never paste credentials into the workflow file.
4. Run manually. Each execution sends at most two bounded requests. The JSON sample is valid; the CSV example is intentionally flawed and should report a duplicate row, duplicate header, empty cell and uneven row. An overall quality failure for that sample is expected.
5. To adapt it, replace the synthetic examples with your own data source. Each item must have `kind: "json"` and `payloadJson` (optionally `schema`) or `kind: "csv"` and `csv` (optionally `delimiter` and `hasHeader`). Keep the **Prepare bounded requests** and **Summarize quality gate** controls. Test with synthetic data before sending actual client data.

## Scope and privacy

- JSON: syntax and limited schema subset (`type`, `required`, `properties`), not full JSON Schema compliance.
- CSV: structural diagnostics only, not automatic repair or business-rule validation.
- 64 KiB maximum each source input; 8 KiB schema; 128 KiB serialized body; CSV server limit 1,000 logical rows and 100 columns.
- HTTPS to fixed gateway hostname, no redirects or automatic retries, 15-second timeout.
- The API response omits raw source values. n8n and RapidAPI may retain request or execution data according to their own configuration and terms; only transmit information you are authorized to share. The workflow disables saved manual/success/error execution data where the n8n version supports those settings, but does not control gateway telemetry.
- A 200 HTTP response is not proof of passing quality: check `qualityPass` and `allChecksCompleted` in the final report. A transport failure stops the workflow or results in an explicit failure signal.

## Evidence / release status

The underlying RapidAPI gateway has three verified real synthetic executions: valid JSON, good CSV and CSV with four expected defects. The actual validation engine was separately exercised by twelve local workflow contract checks; public tests here use response fixtures, not the commercial engine. Run `node --test workflow.test.mjs` with Node 20+.

The actual workflow was imported into an isolated n8n 2.50.24 runtime (six nodes, four connections, inactive). A local clone altered only the transport to a loopback server backed by the existing validation motors, using synthetic authorization; execution status was success, with both HTTP 200 responses, JSON passing and CSV correctly flagged for four defects. See runtime-evidence.json. The live RapidAPI gateway was separately tested previously; this n8n runtime test made no live marketplace calls. The Creator Hub account xpexsystem is authenticated. Template #27419 was submitted after AI feedback and is pending human review. The revised JSON imports with nine nodes, including four sticky notes; all five executable nodes and four edges remain byte-identical. The 24 local tests passed again. No independent customer, subscription or sponsorship is claimed.

Official references:
- [n8n workflow import/export](https://docs.n8n.io/workflows/export-import/)
- [HTTP Request node](https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.httprequest/)
- [Creator Hub](https://support.n8n.io/article/becoming-an-n8n-template-creator-and-getting-help)

## Instruções em português

Importe o JSON no n8n, selecione uma credencial HTTP Header Auth própria (nome do cabeçalho X-RapidAPI-Key) e execute manualmente. O exemplo envia duas chamadas: JSON válido e CSV com quatro problemas. Veja o resumo final antes de encaminhar dados a outros agentes. Nunca inclua chaves, documentos pessoais ou dados de clientes sem autorização. O plano BASIC tem 100 chamadas gratuitas mensais, com limite rígido; verifique sua quota e regras de tráfego antes de usar dados reais.

**Empresa:** XPeX Systems AI · [site](https://xpex-systems-ai.vercel.app/) · [Agent Atlas](https://agent-atlas-kappa.vercel.app/)
