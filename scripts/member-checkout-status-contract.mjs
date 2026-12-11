// Public response shape and expected-mode contract; never infer authority from the response.
export function assertPublicCheckoutMode(body,mode){
 const fail=()=>{throw Error("public checkout status does not match independently declared release mode")};
 if(!["disabled","configured"].includes(mode)||!body||typeof body!=="object"||Array.isArray(body))fail();
 const keys=["checkoutAvailable","membershipVerificationAvailable","paymentProvider","status"];
 if(Object.keys(body).length!==keys.length||keys.some(k=>!Object.hasOwn(body,k)))fail();
 if(body.checkoutAvailable!==(mode==="configured")||body.membershipVerificationAvailable!==false||body.paymentProvider!=="PayFast"||body.status!==(mode==="configured"?"commercial_release_configured":"pending_secure_payment_integration"))fail();
 return true;
}
