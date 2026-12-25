# @sharpapi/n8n-nodes-bank-statement-parser

**SharpAPI Bank Statement Parser for n8n.** Drop a bank statement into n8n and get every transaction as a categorized row, with a check that the balances add up. Reads PDF, scanned and CSV statements.

Powered by [SharpAPI](https://sharpapi.com). One focused node, no glue code, no polling logic to maintain. SharpAPI also publishes the [Invoice Parser](https://www.npmjs.com/package/@sharpapi/n8n-nodes-invoice-parser), [Document Translator](https://www.npmjs.com/package/@sharpapi/n8n-nodes-document-translator), [Resume Parser](https://www.npmjs.com/package/@sharpapi/n8n-nodes-resume-parser) and [Resume Job Match Score](https://www.npmjs.com/package/@sharpapi/n8n-nodes-resume-job-match-score) nodes.

## Installation

Follow the [community nodes installation guide](https://docs.n8n.io/integrations/community-nodes/installation-and-management/) and use the package name `@sharpapi/n8n-nodes-bank-statement-parser`.

Self-hosted, from the CLI:

```bash
mkdir -p ~/.n8n/nodes
cd ~/.n8n/nodes
npm install @sharpapi/n8n-nodes-bank-statement-parser
```

Then restart n8n.

## Credentials

1. Create an account at [sharpapi.com](https://sharpapi.com) and generate an API key in the dashboard.
2. In n8n, add a **SharpAPI Bank Statement Parser API** credential and paste the key.
3. The credential test calls `GET /ping`, so a green check means the key is valid.

Each SharpAPI package has a credential of its own, because n8n does not allow two packages to define the same one. You can use the same API key in all of them.

## Usage

The node takes its file in one of two ways, chosen with **Input Type**:

- **Binary File** (default): connect any node that produces a file (Gmail, Google Drive, HTTP Request, Read/Write Files from Disk, Form Trigger, Webhook) and set **Input Binary Field** to the field holding it, usually `data`. A Form Trigger names the field after the form field's label.
- **File URL**: the node downloads the file from a public HTTP or HTTPS URL itself. The download is sent without your SharpAPI key.

The node also sets `usableAsTool`, so an AI Agent can call it mid-conversation. n8n hands a tool only the arguments the model chose, never the files in the conversation, so use **File URL** as the input type when you attach it as a tool, and let the model fill it in: click the sparkle icon next to **File URL**, or set it to `{{ $fromAI('fileUrl', 'URL of the document to process', 'string') }}`. Try it with [this sample statement](https://raw.githubusercontent.com/sharpapi/n8n-nodes-bank-statement-parser/main/examples/sample-bank-statement.pdf) from a fictional bank.

SharpAPI recognises the file format by its **file name extension**, so the binary field needs a file name such as `statement.pdf`, and a File URL has to end in one, before any `?`. A share link without a file name in its path is refused.

## Bank Statement Parser

Accepted files: PDF (text or scanned), JPG, PNG, TIFF and CSV exports. Max 20 MB and 50 pages, or 10,000 rows for CSV.

- Append every transaction of a monthly statement emailed by the bank to a Google Sheet
- Categorize business spending into your own chart of accounts before booking it
- Check a client's statements for income and recurring costs in a lending or onboarding flow
- Flag statements whose balances do not add up for a human to review

| Option | Default | Notes |
| --- | --- | --- |
| Categories | built-in list | Your own categories, comma-separated or a JSON array, max 50. A transaction that fits none of them gets `category: null` |
| Output | Whole Statement | **One Item per Transaction** turns each transaction into its own item |
| Simplify Output | true | Returns the parsed result instead of the full job envelope |
| Poll Interval (Seconds) | 5 | Used when the API sends no `Retry-After` header |
| Max Wait Time (Seconds) | 900 | Node fails once exceeded. Scans go through OCR first and take longer |

**Output, Whole Statement:** `account` (holder, bank, IBAN, account number, currency), `period`, `opening_balance`, `closing_balance`, `transactions[]` and `reconciliation`. Each transaction has a date, description, counterparty, signed amount (money out is negative), currency, running balance, category with confidence, and page.

**Output, One Item per Transaction:** the transaction's own fields plus `statement_iban`, `statement_currency`, `statement_period_from`, `statement_period_to` and `statement_balanced`, so a spreadsheet row makes sense on its own.

**Check the balance.** A statement that does not add up still succeeds, with `reconciliation.balanced` set to `false` and the pages to look at in `suspect_pages`. It is `null` when the statement prints no balances.

**Retention and billing.** SharpAPI erases the uploaded file and the result after 7 days, so store what you need. You are billed for the words of the statement plus the words of the returned transactions; failed jobs are free. A file your remaining quota cannot cover is refused before it is processed.

## Example workflows

- [Bank Statement Parser](https://github.com/sharpapi/n8n-nodes-bank-statement-parser/blob/main/examples/bank-statement-parser.json): takes a statement from an n8n form and returns one item per transaction.
- [Bank statements from Gmail to Google Sheets](https://github.com/sharpapi/n8n-nodes-bank-statement-parser/blob/main/examples/gmail-to-google-sheets.json): appends every transaction of an emailed statement to a sheet, and posts to Slack when the balances do not add up.

Import one into n8n with **Import from File**, then pick your credentials and fill in the placeholders.

## Development

Requires Node.js 24 or newer for `npm run dev`; everything else runs on Node 22.

```bash
npm run setup       # npm install --ignore-scripts
npm run dev         # local n8n with this package linked, rebuilt on change
npm run typecheck
npm run lint
npm run build
npm test            # unit tests, no network
```

## Resources

- [SharpAPI documentation](https://sharpapi.com/documentation)
- [n8n community nodes documentation](https://docs.n8n.io/integrations/community-nodes/)
- [Source code](https://github.com/sharpapi/n8n-nodes-bank-statement-parser)

## License

[MIT](LICENSE.md)
