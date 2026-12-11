import {test} from 'node:test';
import assert from 'node:assert/strict';
import {reconcileApplicableCI} from './gp23-full-ci-reconciliation.mjs';
const cases=[
  [
    "complete",
    {
      "head": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      "inventoryVerified": true,
      "expected": [
        {
          "workflowId": 10,
          "jobs": [
            "validate"
          ]
        }
      ],
      "runs": [
        {
          "id": 1,
          "workflow_id": 10,
          "check_suite_id": 20,
          "event": "pull_request",
          "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "status": "completed",
          "conclusion": "success"
        }
      ],
      "checks": [
        {
          "id": 2,
          "name": "validate",
          "check_suite": {
            "id": 20
          },
          "app": {
            "id": 15368
          },
          "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "status": "completed",
          "conclusion": "success"
        }
      ]
    },
    true
  ],
  [
    "missing check",
    {
      "head": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      "inventoryVerified": true,
      "expected": [
        {
          "workflowId": 10,
          "jobs": [
            "validate"
          ]
        }
      ],
      "runs": [
        {
          "id": 1,
          "workflow_id": 10,
          "check_suite_id": 20,
          "event": "pull_request",
          "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "status": "completed",
          "conclusion": "success"
        }
      ],
      "checks": []
    },
    false
  ],
  [
    "missing workflow",
    {
      "head": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      "inventoryVerified": true,
      "expected": [
        {
          "workflowId": 10,
          "jobs": [
            "validate"
          ]
        }
      ],
      "runs": [],
      "checks": [
        {
          "id": 2,
          "name": "validate",
          "check_suite": {
            "id": 20
          },
          "app": {
            "id": 15368
          },
          "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "status": "completed",
          "conclusion": "success"
        }
      ]
    },
    false
  ],
  [
    "failed job",
    {
      "head": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      "inventoryVerified": true,
      "expected": [
        {
          "workflowId": 10,
          "jobs": [
            "validate"
          ]
        }
      ],
      "runs": [
        {
          "id": 1,
          "workflow_id": 10,
          "check_suite_id": 20,
          "event": "pull_request",
          "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "status": "completed",
          "conclusion": "success"
        }
      ],
      "checks": [
        {
          "id": 2,
          "name": "validate",
          "check_suite": {
            "id": 20
          },
          "app": {
            "id": 15368
          },
          "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "status": "completed",
          "conclusion": "failure"
        }
      ]
    },
    false
  ],
  [
    "stale job",
    {
      "head": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      "inventoryVerified": true,
      "expected": [
        {
          "workflowId": 10,
          "jobs": [
            "validate"
          ]
        }
      ],
      "runs": [
        {
          "id": 1,
          "workflow_id": 10,
          "check_suite_id": 20,
          "event": "pull_request",
          "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "status": "completed",
          "conclusion": "success"
        }
      ],
      "checks": [
        {
          "id": 2,
          "name": "validate",
          "check_suite": {
            "id": 20
          },
          "app": {
            "id": 15368
          },
          "head_sha": "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
          "status": "completed",
          "conclusion": "success"
        }
      ]
    },
    false
  ],
  [
    "wrong app",
    {
      "head": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      "inventoryVerified": true,
      "expected": [
        {
          "workflowId": 10,
          "jobs": [
            "validate"
          ]
        }
      ],
      "runs": [
        {
          "id": 1,
          "workflow_id": 10,
          "check_suite_id": 20,
          "event": "pull_request",
          "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "status": "completed",
          "conclusion": "success"
        }
      ],
      "checks": [
        {
          "id": 2,
          "name": "validate",
          "check_suite": {
            "id": 20
          },
          "app": {
            "id": 42
          },
          "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "status": "completed",
          "conclusion": "success"
        }
      ]
    },
    false
  ],
  [
    "wrong suite",
    {
      "head": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      "inventoryVerified": true,
      "expected": [
        {
          "workflowId": 10,
          "jobs": [
            "validate"
          ]
        }
      ],
      "runs": [
        {
          "id": 1,
          "workflow_id": 10,
          "check_suite_id": 20,
          "event": "pull_request",
          "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "status": "completed",
          "conclusion": "success"
        }
      ],
      "checks": [
        {
          "id": 2,
          "name": "validate",
          "check_suite": {
            "id": 99
          },
          "app": {
            "id": 15368
          },
          "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "status": "completed",
          "conclusion": "success"
        }
      ]
    },
    false
  ],
  [
    "unexpected check",
    {
      "head": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      "inventoryVerified": true,
      "expected": [
        {
          "workflowId": 10,
          "jobs": [
            "validate"
          ]
        }
      ],
      "runs": [
        {
          "id": 1,
          "workflow_id": 10,
          "check_suite_id": 20,
          "event": "pull_request",
          "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "status": "completed",
          "conclusion": "success"
        }
      ],
      "checks": [
        {
          "id": 2,
          "name": "validate",
          "check_suite": {
            "id": 20
          },
          "app": {
            "id": 15368
          },
          "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "status": "completed",
          "conclusion": "success"
        },
        {
          "id": 3,
          "name": "other",
          "check_suite": {
            "id": 20
          },
          "app": {
            "id": 15368
          },
          "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "status": "completed",
          "conclusion": "success"
        }
      ]
    },
    false
  ],
  [
    "duplicate run",
    {
      "head": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      "inventoryVerified": true,
      "expected": [
        {
          "workflowId": 10,
          "jobs": [
            "validate"
          ]
        }
      ],
      "runs": [
        {
          "id": 1,
          "workflow_id": 10,
          "check_suite_id": 20,
          "event": "pull_request",
          "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "status": "completed",
          "conclusion": "success"
        },
        {
          "id": 3,
          "workflow_id": 10,
          "check_suite_id": 20,
          "event": "pull_request",
          "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "status": "completed",
          "conclusion": "success"
        }
      ],
      "checks": [
        {
          "id": 2,
          "name": "validate",
          "check_suite": {
            "id": 20
          },
          "app": {
            "id": 15368
          },
          "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "status": "completed",
          "conclusion": "success"
        }
      ]
    },
    false
  ],
  [
    "unverified inventory",
    {
      "head": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      "inventoryVerified": false,
      "expected": [
        {
          "workflowId": 10,
          "jobs": [
            "validate"
          ]
        }
      ],
      "runs": [
        {
          "id": 1,
          "workflow_id": 10,
          "check_suite_id": 20,
          "event": "pull_request",
          "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "status": "completed",
          "conclusion": "success"
        }
      ],
      "checks": [
        {
          "id": 2,
          "name": "validate",
          "check_suite": {
            "id": 20
          },
          "app": {
            "id": 15368
          },
          "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "status": "completed",
          "conclusion": "success"
        }
      ]
    },
    false
  ],
  [
    "explicit extra",
    {
      "head": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      "inventoryVerified": true,
      "expected": [
        {
          "workflowId": 10,
          "jobs": [
            "validate"
          ]
        }
      ],
      "runs": [
        {
          "id": 1,
          "workflow_id": 10,
          "check_suite_id": 20,
          "event": "pull_request",
          "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "status": "completed",
          "conclusion": "success"
        }
      ],
      "checks": [
        {
          "id": 2,
          "name": "validate",
          "check_suite": {
            "id": 20
          },
          "app": {
            "id": 15368
          },
          "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "status": "completed",
          "conclusion": "success"
        },
        {
          "id": 3,
          "name": "Cloudflare",
          "check_suite": {
            "id": 20
          },
          "app": {
            "id": 85455
          },
          "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "status": "completed",
          "conclusion": "success"
        }
      ],
      "extraChecks": [
        {
          "name": "Cloudflare",
          "appId": 85455
        }
      ]
    },
    true
  ],
  [
    "null envelope",
    null,
    false
  ],
  [
    "null workflow",
    {
      "head": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      "inventoryVerified": true,
      "expected": [
        {
          "workflowId": 10,
          "jobs": [
            "validate"
          ]
        }
      ],
      "runs": [
        null
      ],
      "checks": [
        {
          "id": 2,
          "name": "validate",
          "check_suite": {
            "id": 20
          },
          "app": {
            "id": 15368
          },
          "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "status": "completed",
          "conclusion": "success"
        }
      ]
    },
    false
  ],
  [
    "null expected",
    {
      "head": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      "inventoryVerified": true,
      "expected": [
        null
      ],
      "runs": [
        {
          "id": 1,
          "workflow_id": 10,
          "check_suite_id": 20,
          "event": "pull_request",
          "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "status": "completed",
          "conclusion": "success"
        }
      ],
      "checks": [
        {
          "id": 2,
          "name": "validate",
          "check_suite": {
            "id": 20
          },
          "app": {
            "id": 15368
          },
          "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "status": "completed",
          "conclusion": "success"
        }
      ]
    },
    false
  ],
  [
    "null check",
    {
      "head": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      "inventoryVerified": true,
      "expected": [
        {
          "workflowId": 10,
          "jobs": [
            "validate"
          ]
        }
      ],
      "runs": [
        {
          "id": 1,
          "workflow_id": 10,
          "check_suite_id": 20,
          "event": "pull_request",
          "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "status": "completed",
          "conclusion": "success"
        }
      ],
      "checks": [
        null
      ]
    },
    false
  ],
  [
    "null extra",
    {
      "head": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      "inventoryVerified": true,
      "expected": [
        {
          "workflowId": 10,
          "jobs": [
            "validate"
          ]
        }
      ],
      "runs": [
        {
          "id": 1,
          "workflow_id": 10,
          "check_suite_id": 20,
          "event": "pull_request",
          "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "status": "completed",
          "conclusion": "success"
        }
      ],
      "checks": [
        {
          "id": 2,
          "name": "validate",
          "check_suite": {
            "id": 20
          },
          "app": {
            "id": 15368
          },
          "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "status": "completed",
          "conclusion": "success"
        }
      ],
      "extraChecks": [
        null
      ]
    },
    false
  ],
  [
    "invalid run id",
    {
      "head": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      "inventoryVerified": true,
      "expected": [
        {
          "workflowId": 10,
          "jobs": [
            "validate"
          ]
        }
      ],
      "runs": [
        {
          "id": 0,
          "workflow_id": 10,
          "check_suite_id": 20,
          "event": "pull_request",
          "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "status": "completed",
          "conclusion": "success"
        }
      ],
      "checks": [
        {
          "id": 2,
          "name": "validate",
          "check_suite": {
            "id": 20
          },
          "app": {
            "id": 15368
          },
          "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "status": "completed",
          "conclusion": "success"
        }
      ]
    },
    false
  ],
  [
    "invalid check id",
    {
      "head": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      "inventoryVerified": true,
      "expected": [
        {
          "workflowId": 10,
          "jobs": [
            "validate"
          ]
        }
      ],
      "runs": [
        {
          "id": 1,
          "workflow_id": 10,
          "check_suite_id": 20,
          "event": "pull_request",
          "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "status": "completed",
          "conclusion": "success"
        }
      ],
      "checks": [
        {
          "id": 0,
          "name": "validate",
          "check_suite": {
            "id": 20
          },
          "app": {
            "id": 15368
          },
          "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "status": "completed",
          "conclusion": "success"
        }
      ]
    },
    false
  ],
  [
    "duplicate suite",
    {
      "head": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      "inventoryVerified": true,
      "expected": [
        {
          "workflowId": 10,
          "jobs": [
            "validate"
          ]
        },
        {
          "workflowId": 11,
          "jobs": [
            "build"
          ]
        }
      ],
      "runs": [
        {
          "id": 1,
          "workflow_id": 10,
          "check_suite_id": 20,
          "event": "pull_request",
          "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "status": "completed",
          "conclusion": "success"
        },
        {
          "id": 3,
          "workflow_id": 11,
          "check_suite_id": 20,
          "event": "pull_request",
          "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "status": "completed",
          "conclusion": "success"
        }
      ],
      "checks": [
        {
          "id": 2,
          "name": "validate",
          "check_suite": {
            "id": 20
          },
          "app": {
            "id": 15368
          },
          "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "status": "completed",
          "conclusion": "success"
        },
        {
          "id": 4,
          "name": "build",
          "check_suite": {
            "id": 20
          },
          "app": {
            "id": 15368
          },
          "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "status": "completed",
          "conclusion": "success"
        }
      ]
    },
    false
  ]
];
for(const [name,input,want] of cases)test(name,()=>assert.equal(reconcileApplicableCI(input).eligible,want));
