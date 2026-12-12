import test from "node:test";
import assert from "node:assert/strict";
import {assertPublicCheckoutMode} from "./member-checkout-status-contract.mjs";
function cases(make){
 const assert=x=>{if(!x)throw Error("mode test failed")};
 const disabled={checkoutAvailable:false,membershipVerificationAvailable:false,paymentProvider:"PayFast",status:"pending_secure_payment_integration"},configured={...disabled,checkoutAvailable:true,status:"commercial_release_configured"};
 let n=0;const ok=(b,m)=>{assert(make(b,m));n++};const deny=(b,m)=>{let rejected=false;try{make(b,m)}catch{rejected=true}assert(rejected);n++};
 ok(disabled,"disabled");ok(configured,"configured");deny(configured,"disabled");deny(disabled,"configured");deny(configured,undefined);deny(disabled,"");deny(configured,"true");deny({...configured,status:disabled.status},"configured");deny({...disabled,status:configured.status},"disabled");deny({...configured,membershipVerificationAvailable:true},"configured");deny({...configured,checkoutAvailable:"true"},"configured");deny({...configured,paymentProvider:"other"},"configured");deny({...configured,secret:"unexpected"},"configured");deny({checkoutAvailable:true},"configured");deny(null,"configured");deny([],"disabled");return n;
}
test("16 independently declared expected-mode cases",()=>assert.equal(cases(assertPublicCheckoutMode),16));
