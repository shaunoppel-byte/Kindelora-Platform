import {test} from 'node:test';
import assert from 'node:assert/strict';
import {inspectTrigger} from './gp23-trigger-triage.mjs';
function runCases(fn){
 const tests=[
 ["map PR","on:\n  pull_request:\n  push:\n    branches: [main]\njobs: {}","pr-unfiltered"],
 ["list PR","on: [push, pull_request]\njobs: {}","pr-unfiltered"],
 ["single PR","on: pull_request\njobs: {}","pr-unfiltered"],
 ["filtered","on:\n  pull_request:\n    paths:\n      - 'index.html'\njobs: {}","pr-filter-review"],
 ["branch filtered","on:\n  pull_request:\n    branches: [main]\njobs: {}","pr-filter-review"],
 ["types filtered","on:\n  pull_request:\n    types: [opened]\njobs: {}","pr-filter-review"],
 ["manual","on:\n  workflow_dispatch:\n    inputs:\n      a:\n        type: string\njobs: {}","no-direct-pr-trigger"],
 ["scheduled","on:\n  schedule:\n    - cron: '0 0 * * *'\njobs: {}","no-direct-pr-trigger"],
 ["target","on: [pull_request_target, pull_request]\njobs: {}","target-review"],
 ["duplicate on","on: push\non: pull_request","unresolved"],
 ["duplicate event","on: [push, push]","unresolved"],
 ["inline mapping","on: {pull_request: {}}","unresolved"],
 ["alias","on: *trigger","unresolved"],
 ["anchor","on: &trigger\n  pull_request:","unresolved"],
 ["no on","jobs: {}","unresolved"],
 ["tab","on:\n\tpull_request:","unresolved"],
 ["BOM","\ufeffon: push","unresolved"],
 ["quoted on","'on': pull_request","pr-unfiltered"],
 ["empty object","on:\n  pull_request: {}","pr-unfiltered"],
 ["comment","on:\n  # comment\n  pull_request:\n  push:","pr-unfiltered"],
 ["flow comment","on: [push, pull_request] # comment","unresolved"],
 ["call","on: workflow_call","no-direct-pr-trigger"],
 ["nested PR text","on:\n  workflow_dispatch:\n    inputs:\n      pull_request:\n        type: string","no-direct-pr-trigger"],
 ["missing events","on:\njobs: {}","unresolved"]
 ];
 return tests.map(([name,source,want])=>({name,pass:fn(source).kind===want}));
}
for(const c of runCases(inspectTrigger))test(c.name,()=>assert.equal(c.pass,true));
