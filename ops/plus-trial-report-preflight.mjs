// Pipe a local CSV into stdin. Outputs only redacted structural diagnostics.
import {inspectReportBytes} from './plus-trial-report-intake.mjs';
const chunks=[];let size=0;
try{
 for await(const chunk of process.stdin){size+=chunk.length;if(size>1024*1024)throw Error('limit');chunks.push(chunk);}
 const day=process.argv[2];if(process.argv.length>3)throw Error('arguments');
 const r=inspectReportBytes(Buffer.concat(chunks),day===undefined?{}:{declaredDay:day});
 console.log(JSON.stringify(r));if(!r.shapeValid)process.exitCode=1;
}catch{console.log(JSON.stringify({shapeValid:false,reason:'intake_unavailable',providerAuthenticated:false,coverageVerified:false,timezoneVerified:false,verified:false,grantEntitlement:false}));process.exitCode=1;}
