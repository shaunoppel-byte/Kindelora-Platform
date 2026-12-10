import {test} from 'node:test';
import assert from 'node:assert/strict';
import {verifyBaselineProvenance} from './gp23-check-provenance.mjs';
const good={
  "head": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  "base": "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
  "checks": [
    {
      "name": "validate",
      "app": {
        "id": 15368
      },
      "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      "status": "completed",
      "conclusion": "success",
      "check_suite": {
        "id": 1
      }
    },
    {
      "name": "secure-login",
      "app": {
        "id": 15368
      },
      "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      "status": "completed",
      "conclusion": "success",
      "check_suite": {
        "id": 2
      }
    },
    {
      "name": "server-validation",
      "app": {
        "id": 15368
      },
      "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      "status": "completed",
      "conclusion": "success",
      "check_suite": {
        "id": 3
      }
    },
    {
      "name": "zero-cost-guard",
      "app": {
        "id": 15368
      },
      "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      "status": "completed",
      "conclusion": "success",
      "check_suite": {
        "id": 4
      }
    }
  ],
  "runs": [
    {
      "workflow_id": 406695771,
      "path": ".github/workflows/static-qa.yml",
      "check_suite_id": 1,
      "event": "pull_request",
      "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      "status": "completed",
      "conclusion": "success"
    },
    {
      "workflow_id": 425690729,
      "path": ".github/workflows/p0-secure-login-contract.yml",
      "check_suite_id": 2,
      "event": "pull_request",
      "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      "status": "completed",
      "conclusion": "success"
    },
    {
      "workflow_id": 425849282,
      "path": ".github/workflows/payfast-itn-server-validation.yml",
      "check_suite_id": 3,
      "event": "pull_request",
      "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      "status": "completed",
      "conclusion": "success"
    },
    {
      "workflow_id": 409637700,
      "path": ".github/workflows/zero-cost-guard.yml",
      "check_suite_id": 4,
      "event": "pull_request",
      "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      "status": "completed",
      "conclusion": "success"
    }
  ],
  "workflowBlobs": [
    {
      "path": ".github/workflows/static-qa.yml",
      "base": "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
      "head": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      "baseBlob": "cccccccccccccccccccccccccccccccccccccccc",
      "headBlob": "cccccccccccccccccccccccccccccccccccccccc"
    },
    {
      "path": ".github/workflows/p0-secure-login-contract.yml",
      "base": "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
      "head": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      "baseBlob": "cccccccccccccccccccccccccccccccccccccccc",
      "headBlob": "cccccccccccccccccccccccccccccccccccccccc"
    },
    {
      "path": ".github/workflows/payfast-itn-server-validation.yml",
      "base": "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
      "head": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      "baseBlob": "cccccccccccccccccccccccccccccccccccccccc",
      "headBlob": "cccccccccccccccccccccccccccccccccccccccc"
    },
    {
      "path": ".github/workflows/zero-cost-guard.yml",
      "base": "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
      "head": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      "baseBlob": "cccccccccccccccccccccccccccccccccccccccc",
      "headBlob": "cccccccccccccccccccccccccccccccccccccccc"
    }
  ]
};
const cases=[
  [
    "verified",
    {},
    true
  ],
  [
    "duplicate name",
    {
      "checks": [
        {
          "name": "validate",
          "app": {
            "id": 15368
          },
          "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "status": "completed",
          "conclusion": "success",
          "check_suite": {
            "id": 1
          }
        },
        {
          "name": "secure-login",
          "app": {
            "id": 15368
          },
          "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "status": "completed",
          "conclusion": "success",
          "check_suite": {
            "id": 2
          }
        },
        {
          "name": "server-validation",
          "app": {
            "id": 15368
          },
          "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "status": "completed",
          "conclusion": "success",
          "check_suite": {
            "id": 3
          }
        },
        {
          "name": "zero-cost-guard",
          "app": {
            "id": 15368
          },
          "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "status": "completed",
          "conclusion": "success",
          "check_suite": {
            "id": 4
          }
        },
        {
          "name": "validate",
          "app": {
            "id": 15368
          },
          "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "status": "completed",
          "conclusion": "success",
          "check_suite": {
            "id": 1
          }
        }
      ]
    },
    false
  ],
  [
    "wrong app",
    {
      "checks": [
        {
          "name": "validate",
          "app": {
            "id": 1
          },
          "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "status": "completed",
          "conclusion": "success",
          "check_suite": {
            "id": 1
          }
        },
        {
          "name": "secure-login",
          "app": {
            "id": 15368
          },
          "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "status": "completed",
          "conclusion": "success",
          "check_suite": {
            "id": 2
          }
        },
        {
          "name": "server-validation",
          "app": {
            "id": 15368
          },
          "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "status": "completed",
          "conclusion": "success",
          "check_suite": {
            "id": 3
          }
        },
        {
          "name": "zero-cost-guard",
          "app": {
            "id": 15368
          },
          "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "status": "completed",
          "conclusion": "success",
          "check_suite": {
            "id": 4
          }
        }
      ]
    },
    false
  ],
  [
    "wrong workflow",
    {
      "runs": [
        {
          "workflow_id": 999,
          "path": ".github/workflows/static-qa.yml",
          "check_suite_id": 1,
          "event": "pull_request",
          "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "status": "completed",
          "conclusion": "success"
        },
        {
          "workflow_id": 425690729,
          "path": ".github/workflows/p0-secure-login-contract.yml",
          "check_suite_id": 2,
          "event": "pull_request",
          "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "status": "completed",
          "conclusion": "success"
        },
        {
          "workflow_id": 425849282,
          "path": ".github/workflows/payfast-itn-server-validation.yml",
          "check_suite_id": 3,
          "event": "pull_request",
          "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "status": "completed",
          "conclusion": "success"
        },
        {
          "workflow_id": 409637700,
          "path": ".github/workflows/zero-cost-guard.yml",
          "check_suite_id": 4,
          "event": "pull_request",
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
      "runs": [
        {
          "workflow_id": 406695771,
          "path": ".github/workflows/static-qa.yml",
          "check_suite_id": 999,
          "event": "pull_request",
          "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "status": "completed",
          "conclusion": "success"
        },
        {
          "workflow_id": 425690729,
          "path": ".github/workflows/p0-secure-login-contract.yml",
          "check_suite_id": 2,
          "event": "pull_request",
          "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "status": "completed",
          "conclusion": "success"
        },
        {
          "workflow_id": 425849282,
          "path": ".github/workflows/payfast-itn-server-validation.yml",
          "check_suite_id": 3,
          "event": "pull_request",
          "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "status": "completed",
          "conclusion": "success"
        },
        {
          "workflow_id": 409637700,
          "path": ".github/workflows/zero-cost-guard.yml",
          "check_suite_id": 4,
          "event": "pull_request",
          "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "status": "completed",
          "conclusion": "success"
        }
      ]
    },
    false
  ],
  [
    "wrong event",
    {
      "runs": [
        {
          "workflow_id": 406695771,
          "path": ".github/workflows/static-qa.yml",
          "check_suite_id": 1,
          "event": "push",
          "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "status": "completed",
          "conclusion": "success"
        },
        {
          "workflow_id": 425690729,
          "path": ".github/workflows/p0-secure-login-contract.yml",
          "check_suite_id": 2,
          "event": "pull_request",
          "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "status": "completed",
          "conclusion": "success"
        },
        {
          "workflow_id": 425849282,
          "path": ".github/workflows/payfast-itn-server-validation.yml",
          "check_suite_id": 3,
          "event": "pull_request",
          "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "status": "completed",
          "conclusion": "success"
        },
        {
          "workflow_id": 409637700,
          "path": ".github/workflows/zero-cost-guard.yml",
          "check_suite_id": 4,
          "event": "pull_request",
          "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "status": "completed",
          "conclusion": "success"
        }
      ]
    },
    false
  ],
  [
    "stale head",
    {
      "checks": [
        {
          "name": "validate",
          "app": {
            "id": 15368
          },
          "head_sha": "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
          "status": "completed",
          "conclusion": "success",
          "check_suite": {
            "id": 1
          }
        },
        {
          "name": "secure-login",
          "app": {
            "id": 15368
          },
          "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "status": "completed",
          "conclusion": "success",
          "check_suite": {
            "id": 2
          }
        },
        {
          "name": "server-validation",
          "app": {
            "id": 15368
          },
          "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "status": "completed",
          "conclusion": "success",
          "check_suite": {
            "id": 3
          }
        },
        {
          "name": "zero-cost-guard",
          "app": {
            "id": 15368
          },
          "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "status": "completed",
          "conclusion": "success",
          "check_suite": {
            "id": 4
          }
        }
      ]
    },
    false
  ],
  [
    "modified workflow",
    {
      "workflowBlobs": [
        {
          "path": ".github/workflows/static-qa.yml",
          "base": "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
          "head": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "baseBlob": "cccccccccccccccccccccccccccccccccccccccc",
          "headBlob": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
        },
        {
          "path": ".github/workflows/p0-secure-login-contract.yml",
          "base": "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
          "head": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "baseBlob": "cccccccccccccccccccccccccccccccccccccccc",
          "headBlob": "cccccccccccccccccccccccccccccccccccccccc"
        },
        {
          "path": ".github/workflows/payfast-itn-server-validation.yml",
          "base": "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
          "head": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "baseBlob": "cccccccccccccccccccccccccccccccccccccccc",
          "headBlob": "cccccccccccccccccccccccccccccccccccccccc"
        },
        {
          "path": ".github/workflows/zero-cost-guard.yml",
          "base": "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
          "head": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "baseBlob": "cccccccccccccccccccccccccccccccccccccccc",
          "headBlob": "cccccccccccccccccccccccccccccccccccccccc"
        }
      ]
    },
    false
  ],
  [
    "missing file",
    {
      "workflowBlobs": [
        {
          "path": ".github/workflows/p0-secure-login-contract.yml",
          "base": "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
          "head": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "baseBlob": "cccccccccccccccccccccccccccccccccccccccc",
          "headBlob": "cccccccccccccccccccccccccccccccccccccccc"
        },
        {
          "path": ".github/workflows/payfast-itn-server-validation.yml",
          "base": "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
          "head": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "baseBlob": "cccccccccccccccccccccccccccccccccccccccc",
          "headBlob": "cccccccccccccccccccccccccccccccccccccccc"
        },
        {
          "path": ".github/workflows/zero-cost-guard.yml",
          "base": "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
          "head": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "baseBlob": "cccccccccccccccccccccccccccccccccccccccc",
          "headBlob": "cccccccccccccccccccccccccccccccccccccccc"
        }
      ]
    },
    false
  ],
  [
    "stale base blob evidence",
    {
      "workflowBlobs": [
        {
          "path": ".github/workflows/static-qa.yml",
          "base": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "head": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "baseBlob": "cccccccccccccccccccccccccccccccccccccccc",
          "headBlob": "cccccccccccccccccccccccccccccccccccccccc"
        },
        {
          "path": ".github/workflows/p0-secure-login-contract.yml",
          "base": "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
          "head": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "baseBlob": "cccccccccccccccccccccccccccccccccccccccc",
          "headBlob": "cccccccccccccccccccccccccccccccccccccccc"
        },
        {
          "path": ".github/workflows/payfast-itn-server-validation.yml",
          "base": "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
          "head": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "baseBlob": "cccccccccccccccccccccccccccccccccccccccc",
          "headBlob": "cccccccccccccccccccccccccccccccccccccccc"
        },
        {
          "path": ".github/workflows/zero-cost-guard.yml",
          "base": "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
          "head": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "baseBlob": "cccccccccccccccccccccccccccccccccccccccc",
          "headBlob": "cccccccccccccccccccccccccccccccccccccccc"
        }
      ]
    },
    false
  ],
  [
    "failed job",
    {
      "checks": [
        {
          "name": "validate",
          "app": {
            "id": 15368
          },
          "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "status": "completed",
          "conclusion": "failure",
          "check_suite": {
            "id": 1
          }
        },
        {
          "name": "secure-login",
          "app": {
            "id": 15368
          },
          "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "status": "completed",
          "conclusion": "success",
          "check_suite": {
            "id": 2
          }
        },
        {
          "name": "server-validation",
          "app": {
            "id": 15368
          },
          "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "status": "completed",
          "conclusion": "success",
          "check_suite": {
            "id": 3
          }
        },
        {
          "name": "zero-cost-guard",
          "app": {
            "id": 15368
          },
          "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "status": "completed",
          "conclusion": "success",
          "check_suite": {
            "id": 4
          }
        }
      ]
    },
    false
  ],
  [
    "failed run",
    {
      "runs": [
        {
          "workflow_id": 406695771,
          "path": ".github/workflows/static-qa.yml",
          "check_suite_id": 1,
          "event": "pull_request",
          "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "status": "completed",
          "conclusion": "failure"
        },
        {
          "workflow_id": 425690729,
          "path": ".github/workflows/p0-secure-login-contract.yml",
          "check_suite_id": 2,
          "event": "pull_request",
          "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "status": "completed",
          "conclusion": "success"
        },
        {
          "workflow_id": 425849282,
          "path": ".github/workflows/payfast-itn-server-validation.yml",
          "check_suite_id": 3,
          "event": "pull_request",
          "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "status": "completed",
          "conclusion": "success"
        },
        {
          "workflow_id": 409637700,
          "path": ".github/workflows/zero-cost-guard.yml",
          "check_suite_id": 4,
          "event": "pull_request",
          "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "status": "completed",
          "conclusion": "success"
        }
      ]
    },
    false
  ]
];
for(const [name,patch,want] of cases)test(name,()=>assert.equal(verifyBaselineProvenance({...good,...patch}).verified,want));
