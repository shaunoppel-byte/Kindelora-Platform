import {test} from 'node:test';
import assert from 'node:assert/strict';
import {trafficWindow} from '../functions/api/member/_traffic-window.mjs';
const now=new Date('2026-12-02T11:10:37Z');
test('rolling seven days crosses month with exact 168 hours',()=>assert.equal(trafficWindow('rolling7',now).start.toISOString(),'2026-11-25T11:10:37.000Z'));
test('calendar week differs from rolling window',()=>assert.equal(trafficWindow('week',now).start.toISOString(),'2026-11-26T00:00:00.000Z'));
test('month and launch preserve distinct reporting windows',()=>{assert.equal(trafficWindow('month',now).start.toISOString(),'2026-12-01T00:00:00.000Z');assert.equal(trafficWindow('launch',now).start.toISOString(),'2026-11-27T00:00:00.000Z');});
test('today and invalid periods',()=>{assert.equal(trafficWindow('today',now).start.toISOString(),'2026-12-02T00:00:00.000Z');assert.equal(trafficWindow('unknown',now).error,'invalid_period');});
test('unsupported launch history and prelaunch clock fail closed',()=>{assert.equal(trafficWindow('launch',new Date('2027-04-01T00:00:00Z')).error,'period_unavailable');assert.equal(trafficWindow('launch',new Date('2026-11-26T00:00:00Z')).error,'period_unavailable');});
