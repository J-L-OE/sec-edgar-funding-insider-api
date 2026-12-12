# SEC EDGAR Funding (Form D), Insider & 8-K API

Extract live US private fundraising rounds (**Form D / D/A**), insider trading disclosures (**Form 4**), and corporate events (**8-K / 10-K / 10-Q**) directly from the **official SEC EDGAR EFTS API**, with optional **Form D XML enrichment** (industry group, total offering size, amount sold, issuer phone, and founders/executives).

## Built For

* **VC & Startup Deal Sourcing:** Track newly filed Form D rounds daily by state (`CA`, `NY`, `DE`, `TX`) or keyword (`AI`, `software`, `biotech`).
* **B2B Outbound & Clay / n8n Enrichment:** Reach newly funded companies with verified executive names and issuer phone numbers.
* **Market Intelligence:** Monitor Form 4 insider buys/sells and 8-K announcements.

## Transparent Pay-Per-Event Pricing

| Event | Price | Trigger |
| :--- | :--- | :--- |
| `filing-returned` | **$0.002** ($2.00 / 1K) | Charged per matching SEC filing returned |
| `form-d-xml-enriched` | **$0.002** ($2.00 / 1K) | Optional add-on when `enrichFormDXml` extracts offering/executive XML data |

## Legal & Compliance

Uses exclusively the official public US SEC EDGAR EFTS search endpoint and public EDGAR XML filings with a compliant descriptive User-Agent.
