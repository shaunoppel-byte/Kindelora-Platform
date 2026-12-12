# REFLECT — disabled Cloudflare staging provider candidate
12 December 2026 | #1413 and #1414 | HOLD: do not deploy, bind, migrate or activate.
 
Two example Wrangler configurations and named WorkerEntrypoint adapters are prepared under ops/reflect-d1/cloudflare-staging/. Both default HTTP handlers unconditionally return 503. Named handlers are disabled by default, catch configuration failures and use existing private runtime handlers only. No public staging browser entrypoint is supplied; this is a private-service foundation, not a deployable complete customer journey.
 
The source config grants only synthetic member and reference D1 access and a named issuance service binding. Vault config grants only journal D1 access and named authority service binding. The staging member pepper must be a new isolated secret, never the existing production pepper. No actual secret is included. Resource IDs are owner-provided and must be independently verified against provider bindings. The placeholder example.invalid origins are deliberately non-routable. No route, workers.dev URL, version/preview URL, production database or commercial configuration is enabled.
 
## Review and eventual deployment ordering
- Independent migration review #1414, identity/capacity checks, schema installation acceptance and provider-specific security review remain blocking.
- Verify current supported Wrangler version and compatibility date, named fetch entrypoint binding behavior and build with the approved toolchain; Wrangler unavailable in current container. No native workerd or provider dry-run completed. No automatic CI or deployment added.
- The example configurations refer to each other. Cloudflare requires a service target to exist before its caller can deploy. A separately reviewed disabled bootstrap sequence is required: create an isolated deny-only target with no service bindings or public URLs, add the second disabled target, then attach the reciprocal binding to the first, confirming actual entrypoint and resource identities. Do not execute now. Do not weaken existing projects or reuse live Worker names. Test call depth, cancellation, quota, timeout and retry behavior. Verify both private handlers deny unapproved callers via actual provider routing, including version/preview URLs; named class and route settings are not proof of enforcement.
- Only after these prerequisites, prepare separately reviewed Access-protected browser-facing source/vault routes, synthetic member session provisioning, trusted issuance/authority capabilities and full real-provider regression. Do not route private RPC through browser routes. Public adapters, actual auth lifecycle, native D1, library/print UI and final production checks remain separate. Verify log/trace/redaction settings at account and worker level before synthetic tests; config observability false alone is not proof.
- Never deploy example files by habit. Leave activation false. Preserve no additional spend; no live data, trial activation, registration or PayFast edits.
 
Official references:
https://developers.cloudflare.com/workers/wrangler/configuration/
https://developers.cloudflare.com/workers/runtime-apis/bindings/service-bindings/
https://developers.cloudflare.com/workers/runtime-apis/bindings/service-bindings/rpc/
https://developers.cloudflare.com/workers/configuration/routing/workers-dev/
 
Local QA: Node v22.16.0, 26/26 passing (6 provider template/adapter tests with simulated WorkerEntrypoint, 20 existing runtime/gateway/issuance regressions), no failures or skips. This is not a provider acceptance, deploy, independent review or release approval. All six release gates remain open.
