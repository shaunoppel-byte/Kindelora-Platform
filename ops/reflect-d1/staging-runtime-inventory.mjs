// Candidate staging configuration validation. Operator inventory is NOT provider attestation.
const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(x);
export function requireStagingInventory(inventory,enabled){
 const ids=[inventory?.vaultId,inventory?.memberId,inventory?.referenceId];
 if(enabled!==true||inventory?.environment!=='staging'||inventory?.vaultName!=='kindelora-reflect-staging'||inventory?.memberName!=='kindelora-reflect-member-staging'||inventory?.referenceName!=='kindelora-reflect-source-ref-staging'||!ids.every(uuid)||new Set(ids).size!==3)throw Error('Staging inventory unavailable');
 return Object.freeze({...inventory});
}
