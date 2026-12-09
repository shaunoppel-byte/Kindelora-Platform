import {test} from 'node:test';
import assert from 'node:assert/strict';
import {evaluateRelease} from './gp23-release-evidence.mjs';
const good={
  "head": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  "base": "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
  "observedHead": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  "observedBase": "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
  "open": true,
  "draft": false,
  "mergeable": true,
  "upToDate": true,
  "rulesVerified": true,
  "noBypass": true,
  "inventoryComplete": true,
  "files": [
    "docs/public-copy/example.md"
  ],
  "protectedContentUnchanged": true,
  "review": {
    "head": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    "base": "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
    "kind": "automated",
    "accepted": true,
    "limitationsRecorded": true,
    "rollbackVerified": true
  },
  "ciInventoryComplete": true,
  "required": [
    {
      "context": "validate",
      "integrationId": 15368
    },
    {
      "context": "secure-login",
      "integrationId": 15368
    },
    {
      "context": "server-validation",
      "integrationId": 15368
    },
    {
      "context": "zero-cost-guard",
      "integrationId": 15368
    }
  ],
  "checks": [
    {
      "context": "validate",
      "integrationId": 15368,
      "head": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      "conclusion": "success",
      "status": "completed"
    },
    {
      "context": "secure-login",
      "integrationId": 15368,
      "head": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      "conclusion": "success",
      "status": "completed"
    },
    {
      "context": "server-validation",
      "integrationId": 15368,
      "head": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      "conclusion": "success",
      "status": "completed"
    },
    {
      "context": "zero-cost-guard",
      "integrationId": 15368,
      "head": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      "conclusion": "success",
      "status": "completed"
    }
  ],
  "applicableWorkflowIds": [
    11
  ],
  "runs": [
    {
      "workflowId": 11,
      "head": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      "status": "completed",
      "conclusion": "success"
    }
  ]
};
const cases=[
  [
    "eligible low risk",
    {},
    true
  ],
  [
    "draft",
    {
      "draft": true
    },
    false
  ],
  [
    "stale head",
    {
      "observedHead": "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb"
    },
    false
  ],
  [
    "stale base",
    {
      "observedBase": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
    },
    false
  ],
  [
    "missing required",
    {
      "required": [
        {
          "context": "secure-login",
          "integrationId": 15368
        },
        {
          "context": "server-validation",
          "integrationId": 15368
        },
        {
          "context": "zero-cost-guard",
          "integrationId": 15368
        }
      ]
    },
    false
  ],
  [
    "failed check",
    {
      "checks": [
        {
          "context": "validate",
          "integrationId": 15368,
          "head": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "conclusion": "failure",
          "status": "completed"
        },
        {
          "context": "secure-login",
          "integrationId": 15368,
          "head": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "conclusion": "success",
          "status": "completed"
        },
        {
          "context": "server-validation",
          "integrationId": 15368,
          "head": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "conclusion": "success",
          "status": "completed"
        },
        {
          "context": "zero-cost-guard",
          "integrationId": 15368,
          "head": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "conclusion": "success",
          "status": "completed"
        }
      ]
    },
    false
  ],
  [
    "pending workflow",
    {
      "runs": [
        {
          "workflowId": 11,
          "head": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "status": "queued"
        }
      ]
    },
    false
  ],
  [
    "skipped required",
    {
      "checks": [
        {
          "context": "validate",
          "integrationId": 15368,
          "head": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "conclusion": "skipped",
          "status": "completed"
        },
        {
          "context": "secure-login",
          "integrationId": 15368,
          "head": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "conclusion": "success",
          "status": "completed"
        },
        {
          "context": "server-validation",
          "integrationId": 15368,
          "head": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "conclusion": "success",
          "status": "completed"
        },
        {
          "context": "zero-cost-guard",
          "integrationId": 15368,
          "head": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "conclusion": "success",
          "status": "completed"
        }
      ]
    },
    false
  ],
  [
    "unknown inventory",
    {
      "inventoryComplete": false
    },
    false
  ],
  [
    "protected payment",
    {
      "files": [
        "functions/api/plus/checkout.js"
      ]
    },
    false
  ],
  [
    "gate changes",
    {
      "files": [
        ".github/workflows/release.yml"
      ]
    },
    false
  ],
  [
    "unknown scope",
    {
      "files": [
        "index.html"
      ]
    },
    false
  ],
  [
    "elevated approval exact head",
    {
      "files": [
        "index.html"
      ],
      "founderApproval": {
        "head": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
        "base": "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
        "scopeVerified": true
      }
    },
    true
  ],
  [
    "approval stale",
    {
      "files": [
        "index.html"
      ],
      "founderApproval": {
        "head": "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
        "base": "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
        "scopeVerified": true
      }
    },
    false
  ],
  [
    "review missing",
    {
      "review": null
    },
    false
  ],
  [
    "unexpected failing workflow",
    {
      "runs": [
        {
          "workflowId": 11,
          "head": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "status": "completed",
          "conclusion": "success"
        },
        {
          "workflowId": 12,
          "head": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "status": "completed",
          "conclusion": "failure"
        }
      ]
    },
    false
  ],
  [
    "duplicate context",
    {
      "checks": [
        {
          "context": "validate",
          "integrationId": 15368,
          "head": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "conclusion": "success",
          "status": "completed"
        },
        {
          "context": "secure-login",
          "integrationId": 15368,
          "head": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "conclusion": "success",
          "status": "completed"
        },
        {
          "context": "server-validation",
          "integrationId": 15368,
          "head": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "conclusion": "success",
          "status": "completed"
        },
        {
          "context": "zero-cost-guard",
          "integrationId": 15368,
          "head": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "conclusion": "success",
          "status": "completed"
        },
        {
          "context": "validate",
          "integrationId": 15368,
          "head": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "conclusion": "success",
          "status": "completed"
        }
      ]
    },
    false
  ],
  [
    "unverified rules",
    {
      "rulesVerified": false
    },
    false
  ],
  [
    "mixed files",
    {
      "files": [
        "docs/public-copy/example.md",
        "sw.js"
      ]
    },
    false
  ]
];
for(const [name,patch,want] of cases)test(name,()=>assert.equal(evaluateRelease({...good,...patch}).eligible,want));
