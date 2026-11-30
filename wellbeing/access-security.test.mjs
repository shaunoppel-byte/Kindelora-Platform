import test from 'node:test';
import assert from 'node:assert/strict';
import {onRequestGet as access} from '../functions/api/wellbeing/access.js';
import {onRequestGet as session} from '../functions/api/wellbeing/session.js';
import {onRequestGet as audio} from '../functions/api/wellbeing/audio.js';
const request=new Request('https://example.test/api/wellbeing/session?id=breathe-01');
for(const handler of [access,session,audio]){
 test(handler.name+' release disabled never touches storage',async()=>{
  const env={WELLBEING_PRIVATE:{get(){assert.fail('storage accessed')}}};
  const response=await handler({request,env});
  assert.equal(response.status,503);
  assert.equal((await response.json()).reason,'wellbeing_not_released');
  assert.match(response.headers.get('cache-control'),/no-store/);
 });
 test(handler.name+' missing auth configuration fails closed',async()=>{
  const response=await handler({request,env:{KINDELORA_WELLBEING_RELEASE_APPROVED:'true'}});
  assert.equal(response.status,503);
  assert.equal((await response.json()).reason,'member_service_unavailable');
 });
 test(handler.name+' anonymous caller cannot read storage',async()=>{
  const env={KINDELORA_WELLBEING_RELEASE_APPROVED:'true',MEMBER_AUTH_ENABLED:'true',MEMBER_AUTH_PEPPER:'x'.repeat(32),DB:{prepare(){assert.fail('anonymous database access')}},WELLBEING_PRIVATE:{get(){assert.fail('storage accessed')}}};
  const response=await handler({request,env});
  assert.equal(response.status,401);
  assert.equal((await response.json()).reason,'authentication_required');
 });
}
