// Offline, read-only source scan. No network, workflow execution or release action.
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {inspectTrigger} from './gp23-trigger-triage.mjs';
const [inventoryFile,sourceDir,revision]=process.argv.slice(2);
if(!inventoryFile||!sourceDir||!['base','correction','reflect'].includes(revision))throw Error('usage: node scripts/gp23-trigger-scan.mjs INVENTORY SOURCE_DIRECTORY base|correction|reflect');
const inv=JSON.parse(fs.readFileSync(inventoryFile,'utf8'));
if(inv.treeComplete!==true||!Array.isArray(inv.entries)||!inv.entries.length||new Set(inv.entries.map(e=>e.path)).size!==inv.entries.length)throw Error('invalid inventory');
const root=fs.realpathSync(sourceDir), dir=path.join(root,'.github','workflows');
if(fs.lstatSync(path.join(root,'.github')).isSymbolicLink()||fs.lstatSync(dir).isSymbolicLink())throw Error('symlink directory');
const expected=new Map(inv.entries.filter(e=>e[revision+'Blob']!==null).map(e=>[e.path,e[revision+'Blob']]));
const actual=fs.readdirSync(dir).filter(n=>/\.ya?ml$/.test(n)).map(n=>'.github/workflows/'+n);
if(actual.length!==expected.size||actual.some(p=>!expected.has(p)))throw Error('workflow inventory mismatch');
const entries=[];
for(const [p,blob] of expected){
 if(!/^\.github\/workflows\/[^/]+\.ya?ml$/.test(p)||! /^[a-f0-9]{40}$/.test(blob))throw Error('invalid inventory entry');
 const file=path.join(root,p);if(!fs.lstatSync(file).isFile())throw Error('not a regular file');
 const bytes=fs.readFileSync(file);
 const digest=createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
 if(digest!==blob)throw Error('source blob mismatch: '+p);
 const source=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(bytes);
 entries.push({path:p,blob,...inspectTrigger(source)});
}
const counts={};for(const e of entries)counts[e.kind]=(counts[e.kind]||0)+1;
console.log(JSON.stringify({revision,commit:inv[revision],counts,entries,releaseEligible:false,reviewRequired:true},null,2));
