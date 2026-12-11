# GP-23 offline workflow trigger scan

Run against an already available exact GitHub source archive or local checkout, never against untrusted executable code. Node 22, standard library only, no installation or network required.

```sh
node scripts/gp23-trigger-scan.mjs quality/gp23-workflow-inventory-1389.json /path/to/extracted-source reflect > reflect-trigger-triage.json
```

Repeat with base and correction source roots. The tool verifies every workflow file against its expected Git blob SHA, rejects missing/extra workflow files and symlink directories, and extracts direct PR, filtered PR, target-review, non-PR and unsupported trigger syntax. It never evaluates path patterns or job conditions, marks a workflow not applicable, or authorizes a merge. Complex YAML stays unresolved. Each result still needs technical review, registered workflow identity and enabled state, trusted exact-head job evidence, and enforcement verification. The existing 20 reviewed paths are unchanged. 24/24 synthetic parser cases ran in the JavaScript tool runtime before commit; native CLI and actual source archive scan remain pending. No new workflow dispatch, ruleset change or PR creation.
