import test from 'node:test';
import assert from 'node:assert/strict';
import {createAnalyticsGate} from '../assets/js/public-analytics-runtime.mjs';
test('default off and explicit activation with revocation',()=>{let consent='granted',sent=0,stopped=0;const location={origin:'https://kindelora.pages.dev',pathname:'/',search:'',hash:''};const opts={location,readConsent:()=>consent,send:()=>sent++,stop:()=>stopped++};assert.equal(createAnalyticsGate(opts).refresh(),false);const gate=createAnalyticsGate({...opts,enabled:true});assert.equal(gate.refresh(),true);gate.refresh();assert.equal(sent,1);consent='denied';assert.equal(gate.refresh(),false);assert.equal(stopped,1);consent='granted';location.search='?private=1';assert.equal(gate.refresh(),false);assert.equal(sent,1);});
