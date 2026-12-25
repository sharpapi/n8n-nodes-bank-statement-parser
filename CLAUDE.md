# @sharpapi/n8n-nodes-bank-statement-parser

One n8n community package with one regular node, `sharpApiBankStatementParser`, calling SharpAPI's
`/finance/parse_bank_statement` endpoint, and one credential,
`sharpApiBankStatementParserApi` ("SharpAPI Bank Statement Parser API").

It follows the approved `sharpapi/n8n-nodes-invoice-parser` package file for
file. That repository's `CLAUDE.md` explains the shared setup in depth: icons,
lint, the `.mts` tests, the codex copy step, polling and releasing. This file
holds only what is specific to this package.

## Ground rules

- One regular node per package and per repository, or n8n's review fails.
- Zero runtime dependencies. `n8n-workflow` is a peer dependency.
- Node code must not touch environment variables or the file system.
- Everything user-facing stays in English.
- No `npm publish`, `gh repo create` or push without being asked.

## Workflow

Use Node 24 (`nvm use`): the lockfile comes from its npm, and `npm ci` on Node
22 reports it as out of sync.

```bash
npm run setup       # npm install --ignore-scripts
npm run typecheck
npm test            # vitest, no network
npm run lint        # must stay completely empty
npm run build
```

## Code shared with the sibling repositories

`nodes/shared/` (except `Config.ts`), the credential icons, `copy-codex.mjs`, `eslint.config.mjs`,
`tsconfig.json`, `index.js`, `LICENSE.md`, `.github/workflows/ci.yml` and every file in
`tests/` except `helpers/node.mts`, `package-invariants.test.mts` and
`bank-statement-parser.test.mts` are byte-identical across all SharpAPI node
repositories. Change them in every repository or in none.

**The credential type must be unique to this package.** Since n8n
[#41433](https://github.com/n8n-io/n8n/pull/41433) (in 2.50.5 and 3.7.6, not in
2.49.9) n8n refuses to install or update a community package that defines a
credential type another installed package has. The three older packages were
built around one shared `sharpApiApi` and still clash with each other.

## Specific to this node

- **Output: One Item per Transaction** copies the statement's IBAN, currency,
  period and `balanced` flag onto every row as `statement_*`. Simplify Output
  off wins over it and returns the job envelope.
- **Results are erased after 7 days.** The status endpoint then answers with
  `{"expired": true, "message": "..."}` as a successful result, which the node
  turns into an error.
- **Categories** is a plain string because the API takes a comma-separated list
  as well as a JSON array.
- Max Wait Time defaults to 900 seconds, not 300, because scans go through OCR.
- **The API picks the file format by file name extension**, not by content. A
  binary field without a file name, or a File URL whose path has no extension,
  is uploaded as `upload` and refused with a 422. The README says so.
- A 402 or 422 refusal reaches the user through `NodeApiError`, which puts the
  API's own message in the error description. A test pins that.

## State, 2026-12-25

Typecheck, lint, tests and build pass. Verified on n8n 2.45.7 with the packed
tarball installed as a community package, against a local fake SharpAPI: the
credential test, the node, its AI tool variant being offered, and the example
workflows with Google, GitHub and Slack stubbed. On n8n 3.7.6 the credential
test and the node pass too, with the invoice parser 1.0.1 installed beside it
from npm. **Not yet run against the live
API.**

Releasing: `GITHUB_TOKEN=$(gh auth token) npm run release` bumps, tags and pushes,
and the tag makes `publish.yml` publish to npm with provenance. 1.0.0 still used an
npm token. From 1.0.1 on there is none: npm must have this repository's
`publish.yml` as the package's trusted publisher, with *allow `npm publish`* ticked.
