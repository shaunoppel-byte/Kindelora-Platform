import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const html=readFileSync(new URL('../introducing-kindelora.html',import.meta.url),'utf8');
test('public introduction contains no executable or embedded content',()=>{assert.doesNotMatch(html,/<(?:script|iframe|object|embed|form|input|textarea)\b|\son\w+\s*=|javascript:/i);assert.doesNotMatch(html,/https?:\/\//i);});
test('public introduction links to existing experience without referrer',()=>{assert.match(html,/href="\/" rel="noreferrer"/);assert.match(html,/name="referrer" content="no-referrer"/);});
