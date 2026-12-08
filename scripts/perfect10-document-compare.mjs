// Compare without emitting page contents, headers, cookies or credentials.
import {createHash} from 'node:crypto';
const digest=s=>createHash('sha256').update(s,'utf8').digest('hex');
const normalize=s=>s.replace(/\r\n/g,'\n');
// Cloudflare Pages automatically inserts its Web Analytics snippet.
// Accept only a single strictly parsed analytics insertion immediately before
// the original closing body. Every other source character must remain identical.
function inspectInsertion(expected,actual){
 const at=expected.lastIndexOf('</body>');
 if(at<0||!actual.startsWith(expected.slice(0,at))||!actual.endsWith(expected.slice(at))||actual.length<=expected.length)return {equivalent:false,tailInsertion:false};
 const insertion=actual.slice(at,actual.length-(expected.length-at));
 if(insertion.length>2048)return {equivalent:false,tailInsertion:true};
 let s=insertion.trim();
 const open='<!-- Cloudflare Web Analytics -->',close='<!-- End Cloudflare Web Analytics -->';
 if(s.startsWith(open)&&s.endsWith(close))s=s.slice(open.length,-close.length).trim();
 const m=/^<script(\s[^<>]*)>\s*<\/script>$/i.exec(s);
 if(!m)return {equivalent:false,tailInsertion:true};
 const attrs=Object.create(null);let rest=m[1];
 while(rest.length){
  if(/^\s*$/.test(rest))break;
  const a=/^\s+([a-z][a-z0-9-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'))?/i.exec(rest);
  if(!a)return {equivalent:false,tailInsertion:true};
  const key=a[1].toLowerCase(),value=a[2]??a[3]??null;
  if(Object.hasOwn(attrs,key)||!['src','data-cf-beacon','type','defer','async','crossorigin','integrity'].includes(key))return {equivalent:false,tailInsertion:true};
  attrs[key]=value;rest=rest.slice(a[0].length);
 }
 const src=attrs.src||'';
 if(!/^https:\/\/static\.cloudflareinsights\.com\/beacon\.min\.js(?:\/[a-zA-Z0-9_-]{1,128})?$/.test(src))return {equivalent:false,tailInsertion:true};
 if(Object.hasOwn(attrs,'type')&&!['module','text/javascript'].includes(attrs.type))return {equivalent:false,tailInsertion:true};
 for(const k of ['defer','async'])if(Object.hasOwn(attrs,k)&&attrs[k]!==null&&attrs[k]!==''&&attrs[k]!==k)return {equivalent:false,tailInsertion:true};
 if(Object.hasOwn(attrs,'crossorigin')&&attrs.crossorigin!=='anonymous')return {equivalent:false,tailInsertion:true};
 if(Object.hasOwn(attrs,'integrity')&&!/^sha(?:256|384|512)-[A-Za-z0-9+/]+={0,2}$/.test(attrs.integrity||''))return {equivalent:false,tailInsertion:true};
 let config;try{config=JSON.parse(attrs['data-cf-beacon']);}catch{return {equivalent:false,tailInsertion:true};}
 if(!config||Array.isArray(config)||typeof config!=='object'||!Object.keys(config).every(k=>['token','spa'].includes(k))||typeof config.token!=='string'||!/^[a-f0-9]{32}$/i.test(config.token)||('spa' in config&&typeof config.spa!=='boolean'))return {equivalent:false,tailInsertion:true};
 return {equivalent:true,tailInsertion:true};
}
export function compareDocument(expected,actual,status){
 const exact=actual===expected;
 const firstDiff=exact?null:(()=>{let i=0;while(i<Math.min(actual.length,expected.length)&&actual[i]===expected[i])i++;return i;})();
 const pattern=/<script\b[^>]*\bsrc=["']https:\/\/static\.cloudflareinsights\.com\/beacon\.min\.js(?:\/[^"' <>\s]*)?["'][^>]*>\s*<\/script>/gi;
 const matches=actual.match(pattern)||[];
 const without=matches.length===1?actual.replace(pattern,''):actual;
 const insertion=exact?{equivalent:false,tailInsertion:false}:inspectInsertion(expected,actual);
 const equivalent=!exact&&insertion.equivalent;
 return {pass:status===200&&(exact||equivalent),comparison:exact?'exact':equivalent?'analytics-insertion-equivalent':'unverified',status,expectedBytes:Buffer.byteLength(expected),actualBytes:Buffer.byteLength(actual),expectedSha256:digest(expected),actualSha256:digest(actual),firstDiff,crlfOnly:!exact&&normalize(actual)===normalize(expected),cloudflareBeaconCount:matches.length,beaconOnlyCandidate:!exact&&matches.length===1&&without===expected,tailInsertion:insertion.tailInsertion};
}
