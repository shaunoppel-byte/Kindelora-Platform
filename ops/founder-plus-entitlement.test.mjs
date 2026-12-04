import test from 'node:test';
import assert from 'node:assert/strict';
import {verifyPlusEntitlement} from '../functions/_lib/plus-entitlement.js';
const now='2026-12-04T12:00:00Z';
function db(paid,grant){return {prepare(sql){return {bind(...args){assert.equal(args[0],'verified-id');return {async first(){if(sql.includes('plus_subscriptions')){if(paid instanceof Error)throw paid;return {entitled:paid}}if(grant instanceof Error)throw grant;assert.match(sql,/revoked_at IS NULL/);assert.match(sql,/email_verified_at IS NOT NULL/);assert.match(sql,/disabled_at IS NULL/);return {entitled:grant}}}}}}}}
for(const [name,paid,grant,expected] of [['paid preserved',1,new Error(),true],['complimentary',0,1,true],['free or revoked',0,0,false],['missing schema',0,new Error(),false],['paid lookup unavailable',new Error(),1,false]])test(name,async()=>assert.equal((await verifyPlusEntitlement({db:db(paid,grant),verifiedIdentitySubject:'verified-id',now})).entitled,expected));
