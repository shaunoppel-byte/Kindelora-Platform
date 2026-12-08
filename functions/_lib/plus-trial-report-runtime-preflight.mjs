// Read-only production binding/schema check, not physical UUID or payment attestation.
const expected=["CREATE TABLE IF NOT EXISTS plus_trial_report_transport_nonces (\n nonce TEXT PRIMARY KEY NOT NULL CHECK(typeof(nonce)='text' AND length(nonce)=32 AND nonce NOT GLOB '*[^0-9a-f]*'),\n issued_ms INTEGER NOT NULL CHECK(typeof(issued_ms)='integer' AND issued_ms>=0),\n consumed_ms INTEGER NOT NULL CHECK(typeof(consumed_ms)='integer' AND consumed_ms>=issued_ms AND consumed_ms-issued_ms<=300000)\n);","CREATE TRIGGER IF NOT EXISTS plus_trial_report_transport_nonces_immutable\nBEFORE UPDATE ON plus_trial_report_transport_nonces\nBEGIN SELECT RAISE(ABORT,'immutable transport nonce'); END;","CREATE TABLE IF NOT EXISTS plus_trial_report_intake_candidates (\n report_sha256 TEXT PRIMARY KEY NOT NULL CHECK(typeof(report_sha256)='text' AND length(report_sha256)=64 AND report_sha256 NOT GLOB '*[^0-9a-f]*'),\n report_bytes INTEGER NOT NULL CHECK(typeof(report_bytes)='integer' AND report_bytes BETWEEN 1 AND 1048576),\n row_count INTEGER NOT NULL CHECK(typeof(row_count)='integer' AND row_count BETWEEN 0 AND 999),\n distinct_day_count INTEGER NOT NULL CHECK(typeof(distinct_day_count)='integer' AND distinct_day_count BETWEEN 0 AND row_count),\n received_ms INTEGER NOT NULL CHECK(typeof(received_ms)='integer' AND received_ms>=0)\n);","CREATE TRIGGER IF NOT EXISTS plus_trial_report_intake_candidates_immutable\nBEFORE UPDATE ON plus_trial_report_intake_candidates\nBEGIN SELECT RAISE(ABORT,'immutable candidate report metadata'); END;"];
const normalize=s=>String(s??'').replace(/\bIF NOT EXISTS\b/gi,'').replace(/\s+/g,'').replace(/;$/,'');
const names=['plus_trial_report_transport_nonces','plus_trial_report_transport_nonces_immutable','plus_trial_report_intake_candidates','plus_trial_report_intake_candidates_immutable'];
const query="SELECT type,name,sql FROM sqlite_master WHERE name IN ('plus_trial_report_transport_nonces','plus_trial_report_transport_nonces_immutable','plus_trial_report_intake_candidates','plus_trial_report_intake_candidates_immutable','members')";
const fail=state=>({ok:false,state,verified:false,grantEntitlement:false});
export async function inspectReportIntakeRuntime(env){
 try{
  if(env?.KINDELORA_REPORT_INTAKE_ENABLED!=='false'||env?.KINDELORA_REPORT_INTAKE_DB_VERIFIED!=='false'||env?.KINDELORA_LIVE_TRIAL_CHECKOUT_RELEASE_APPROVED==='true'||env?.KINDELORA_LIVE_TRIAL_ACCESS_RELEASE_APPROVED==='true')return fail('unsafe_flags');
  if(typeof env.KINDELORA_REPORT_INTAKE_HMAC_HEX!=='string'||!/^[a-f0-9]{64}$/.test(env.KINDELORA_REPORT_INTAKE_HMAC_HEX))return fail('secret_format_unavailable');
  const db=env.REPORT_INTAKE_DB,primary=env.DB,sandbox=env.PAYFAST_SANDBOX_DB;
  if(!db||!primary||!sandbox||db===primary||db===sandbox)return fail('binding_unavailable');
  const read=async binding=>{const r=await binding.prepare(query).all();if(r?.success!==true||!Array.isArray(r.results))throw Error('schema');return r.results;};
  const [report,main,test]=await Promise.all([read(db),read(primary),read(sandbox)]);
  if(report.length!==4||!names.every((n,i)=>report.some(r=>r.name===n&&r.type===(i%2===0?'table':'trigger')&&normalize(r.sql)===normalize(expected[i]))))return fail('report_schema_mismatch');
  if(!main.some(r=>r.name==='members'&&r.type==='table')||[...main,...test].some(r=>names.includes(r.name)))return fail('binding_isolation_unconfirmed');
  return {ok:true,schemaMatched:true,bindingsDifferBySchema:true,secretFormatValid:true,intakeDisabled:true,verified:false,grantEntitlement:false};
 }catch{return fail('runtime_preflight_unavailable');}
}
