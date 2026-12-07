# Company mailbox report discovery (not settlement ingestion)

The owner-approved daily CSV reports are directed to the company Gmail account. The currently connected ChatGPT Gmail account is different. This standalone Apps Script is an optional zero-additional-cost discovery route within Google's quotas; it has not been installed or authorized.

1. In the company account, create a private project at https://script.google.com/ and enable the Advanced Gmail service.
2. Copy Code.gs and the explicit appsscript.json manifest. Review the read-only Gmail OAuth scope before consenting. Do not deploy as a web app or share with other accounts.
3. Run runPayFastReportDiscovery manually. If it returns discovery_only, an optional hourly time-driven trigger may be installed by the owner from the Apps Script editor. No automatic external transport or ledger writes exist. Run runPayFastReportInspection separately to retrieve bounded CSV attachments into memory, check UTF-8, strict CSV shape and calendar timestamps, and log only aggregate shapeValid/shapeRejected counts. This remains read-only and does not verify timezone, sender authenticity, completeness or payment. Do not treat successful structural inspection as release evidence.
4. Zero candidates may mean no report delivered, unexpected sender/format or search limitations; it is not evidence that no transactions occurred. Candidate counts are not evidence of provider authentication, report content, completeness or payment. Do not use From headers as proof of authenticity.
5. Next stage requires actual scheduled report validation, a separately reviewed authenticated transport and report provenance/coverage verification. A trusted payment query and independently validated ITN remain required. Do not enable billing flags based on this discovery.

Google documentation: https://developers.google.com/apps-script/advanced/gmail and https://developers.google.com/apps-script/guides/services/quotas. Confirm the account's free quota before enabling a trigger. No raw messages or report data leave the mailbox in this version.
