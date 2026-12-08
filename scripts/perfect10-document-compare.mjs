// Compare without emitting page contents, headers, cookies or credentials.
import {createHash} from 'node:crypto';
const digest=s=>createHash('sha256').update(s,'utf8').digest('hex');
const normalize=s=>s.replace(/\r\n/g,'\n');
export function compareDocument(expected,actual,status){
 const exact=actual===expected;
 const firstDiff=exact?null:(()=>{let i=0;while(i<Math.min(actual.length,expected.length)&&actual[i]===expected[i])i++;return i;})();
 // Candidate only: never accept a changed HTML body by removing a script.
 const pattern=/<script\b[^>]*\bsrc=["']https:\/\/static\.cloudflareinsights\.com\/beacon\.min\.js(?:\/[^"'<>\s]*)?["'][^>]*>\s*<\/script>/gi;
 const matches=actual.match(pattern)||[];
 const without=matches.length===1?actual.replace(pattern,''):actual;
 return {pass:status===200&&exact,status,expectedBytes:Buffer.byteLength(expected),actualBytes:Buffer.byteLength(actual),expectedSha256:digest(expected),actualSha256:digest(actual),firstDiff,crlfOnly:!exact&&normalize(actual)===normalize(expected),cloudflareBeaconCount:matches.length,beaconOnlyCandidate:!exact&&matches.length===1&&without===expected};
}
