// Review-only standalone Worker candidate; not a Pages Function or deployment entry.
import {DurableObject} from 'cloudflare:workers';
import {SCHEMA,policyFrom,reserveAtomic} from './budget.mjs';
import {admissionFetch} from './handler.mjs';
export class MarketingAdmissionBudget extends DurableObject {
 constructor(ctx,env){
  super(ctx,env);
  ctx.blockConcurrencyWhile(async()=>{ctx.storage.sql.exec(SCHEMA);});
 }
 async reserve(){
  // Only the trusted server clock is used, never a browser or RPC argument.
  return reserveAtomic(this.ctx.storage,policyFrom(this.env),Date.now());
 }
}
export default {fetch:admissionFetch};
