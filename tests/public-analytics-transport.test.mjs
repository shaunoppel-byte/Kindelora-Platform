import test from 'node:test';
import assert from 'node:assert/strict';
import {createGoogleTransport} from '../assets/js/public-analytics-transport.mjs';
import {measurementId} from '../assets/js/public-analytics-policy.mjs';
function fixture(){let consent=true;const scripts=[];const win={location:{origin:'https://kindelora.pages.dev',pathname:'/introducing-kindelora',search:'',hash:''}};const doc={createElement:()=>({remove(){this.removed=true;}}),head:{append:s=>scripts.push(s)}};return {win,scripts,deny:()=>{consent=false;},transport:createGoogleTransport({win,doc,allowed:()=>consent})};}
test('no script without consent',()=>{const f=fixture();f.deny();f.transport.send(measurementId);assert.equal(f.scripts.length,0);});
test('withdrawal before load prevents queued pageview',()=>{const f=fixture();f.transport.send(measurementId);f.deny();f.transport.stop();f.scripts[0].onload();assert.equal(f.win.dataLayer.length,0);assert.equal(f.win['ga-disable-'+measurementId],true);});
test('query strings prevent loading',()=>{const f=fixture();f.win.location.search='?private=1';f.transport.send(measurementId);assert.equal(f.scripts.length,0);});

test('obsolete callback cannot cancel newer load',()=>{const f=fixture();f.transport.send(measurementId);f.transport.stop();f.transport.send(measurementId);f.scripts[0].onload();assert.equal(f.win['ga-disable-'+measurementId],false);assert.notEqual(f.scripts[1].removed,true);f.scripts[1].onload();assert.equal(f.win.dataLayer.length,3);});
