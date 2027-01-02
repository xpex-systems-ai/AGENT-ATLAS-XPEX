# Atlas Genesis — Source of Truth

## Release snapshot

This branch preserves the exact static website delivered to production as Agent Atlas Enterprise V6 on 2027-01-02. The newer V7 brand audit is a separate work-in-progress and is intentionally not represented as the current live release.

- Public portal: https://agent-atlas-kappa.vercel.app/
- Partner Hub: https://agent-atlas-kappa.vercel.app/partners.html
- 168 unique editorial entries, 12 departments and 168 original graphical covers.
- 17 official brand files, 97 provisional site icons, 54 pending marks (including one requiring authorization).
- 289 static files; exact byte-wise SHA-256 manifest in [release-manifest.json](release-manifest.json).

## Local reproduction

Use Python 3.10+ and Node.js from your existing environment. No package installation, API key, database, account sign-in or paid service is required.

```sh
python3 tests/validate_catalog.py
cd public-catalog
python3 -m http.server 8080 --bind 127.0.0.1
```

Open http://127.0.0.1:8080/ in your browser. The catalog, filters, individual profiles, local favorites and bilingual partnership route are static. Mail links open a draft in the visitor's email client; there are no background requests to send mail or payments.

## Release and recovery gate

1. Work on an isolated branch.
2. Preserve registry uniqueness and the 12-department baseline.
3. Reconcile new brand sources, permitted use, icon quality and metadata.
4. Update the release manifest for intentional byte changes; run the offline checks.
5. Validate a protected preview on desktop and mobile, including profile routes, filters and partner links.
6. Request human approval for merge and production changes. Do not automatically publish.
7. Retain the previous Vercel deployment as rollback. Vercel deployment records are evidence for recovery, not permissions to modify accounts.

This branch includes a pull-request and manual CI workflow using GitHub-hosted checks only. It does not deploy anything. This is not a claim of independent third-party audit or a verification of external platforms' API, funding or availability.

