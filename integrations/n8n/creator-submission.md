# Candidate submission — XPeX Data Quality Gate | Validate JSON and Audit CSV

**Category:** Data processing / AI automation / developer utilities

**Description:** Add a lightweight quality gate ahead of AI-agent and CRM workflows. This manual template uses two deterministic RapidAPI endpoints to check JSON syntax and a limited schema subset, and detect structural CSV defects. The sample uses a clean JSON record plus deliberately flawed CSV input; the final node creates a machine-readable pass/review summary. Bring your own RapidAPI key via n8n's credential manager. Each run sends at most two requests. No external AI model, scheduled execution, automated publication or additional service subscription is necessary to test within free quota.

**Users:** automation builders, developers, data integrators and agent workflow engineers.

**Setup:** Import the attached workflow JSON. Create/assign your own header-authentication credential, confirm quota and run with synthetic examples first. This workflow submits input to RapidAPI; do not submit sensitive content without authorization. The API has a free limited tier and an optional paid tier; see its current pricing page.

**Official product:** https://rapidapi.com/jrsmidia8602/api/xpex-data-quality-api

**Validation:** imported into n8n 2.50.24; local isolated runtime execution passed; both calls returned HTTP 200 and expected diagnostics. Public marketplace integration was independently tested.

**Status:** Creator Portal xpexsystem, template #27419. AI feedback addressed with four explicit sticky notes and revised description. Human review submission confirmed 2027-01-02; pending, not published or verified. Do not claim official n8n endorsement.
