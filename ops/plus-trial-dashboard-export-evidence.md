# Native trial reconciliation: dashboard export evidence (8 December 2026)

Owner provided a genuine-looking dashboard download for structural analysis. Only structural findings are recorded here, not the original CSV or actual records.

- UTF-8, quoted CSV, LF line endings, 25 columns and two data rows of consistent width.
- All seven required fields for the existing parser are present: Date, Type, Sign, Currency, Gross, M Payment ID, PF Payment ID.
- Date shape: YYYY-MM-DD HH:mm:ss. Timezone not verified by the export.
- Gross/Fee/Net/Balance: decimal with two fractional digits in both samples; PF Payment ID numeric; merchant reference populated.
- Observed type/sign pairs: Funds Sent / Debit and Topup / Credit. Neither demonstrates a positive subscription receipt.
- Human-readable dashboard labels are NOT interchangeable with the API's FUNDS_RECEIVED/CREDIT labels. Do not normalize unknown or unverified positive labels into evidence. A synthetic Funds Received / Credit fixture is deliberately rejected by the current matcher.
- The daily emailed report may have a different schema or label vocabulary. Dashboard CSV alone establishes neither authenticity nor complete reporting coverage.
- Synthetic 25-column fixtures exercise parser compatibility and rejection of outgoing funds and topups. No private values or original file committed.
- Next: inspect actual scheduled report (or redacted header/label sample), establish delivery provenance, date/time semantics and full coverage including empty days; obtain verified positive subscription receipt evidence without manufacturing a real payment. Continue independent transaction lookup and verified ITN correlation. Do not relax existing history/timestamp/receipt/consent/cancellation or release gates.
