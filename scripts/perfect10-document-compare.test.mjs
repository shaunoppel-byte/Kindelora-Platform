import test from 'node:test';import assert from 'node:assert/strict';import {compareDocument} from './perfect10-document-compare.mjs';
test('exact only, status also required',()=>{assert.equal(compareDocument('a','a',200).pass,true);assert.equal(compareDocument('a','a',503).pass,false);assert.equal(compareDocument('a','b',200).firstDiff,0);});
test('edge beacon candidate is evidence but never counts as exact',()=>{const a='<html></html>',b='<html><script defer src="https://static.cloudflareinsights.com/beacon.min.js/v123" data-cf-beacon="example"></script></html>';const r=compareDocument(a,b,200);assert.equal(r.beaconOnlyCandidate,true);assert.equal(r.pass,false);assert.equal(compareDocument(a,b.replace('<html>','<html>changed'),200).beaconOnlyCandidate,false);assert.doesNotMatch(JSON.stringify(r),/example/);});
test('newline normalization is candidate only',()=>{const r=compareDocument('a\nb','a\r\nb',200);assert.equal(r.crlfOnly,true);assert.equal(r.pass,false);});

const source='<!doctype html><html><body>Unchanged source</body></html>';
const token='a'.repeat(32);
const snippet="<!-- Cloudflare Web Analytics --><script type='module' src='https://static.cloudflareinsights.com/beacon.min.js' data-cf-beacon='{\"token\": \""+token+"\"}'></script><!-- End Cloudflare Web Analytics -->";
const insert=(html,extra)=>html.replace('</body>',extra+'</body>');
test('documented Pages analytics wrapper only is source-equivalent, never byte-identical',()=>{
 const r=compareDocument(source,insert(source,snippet),200);
 assert.equal(r.pass,true);assert.equal(r.comparison,'analytics-insertion-equivalent');assert.notEqual(r.expectedSha256,r.actualSha256);
 assert.equal(compareDocument(source,insert(source,snippet),503).pass,false);
 assert.doesNotMatch(JSON.stringify(r),new RegExp(token));
});
test('reject changed body, extra script, untrusted URL, inline execution, event attrs, duplicates or invalid config',()=>{
 for(const bad of [
  insert(source.replace('Unchanged','Changed'),snippet),
  insert(source,snippet+'<script>alert(1)</script>'),
  insert(source,snippet.replace('static.cloudflareinsights.com','example.invalid')),
  insert(source,snippet.replace('></script>','>alert(1)</script>')),
  insert(source,snippet.replace("type='module'","type='module' onload='alert(1)'")),
  insert(source,snippet.replace("type='module'","type='module' type='module'")),
  insert(source,snippet.replace(token,'not-a-token')),
  insert(source,snippet+snippet),
  insert(source,snippet.replace('<!-- End Cloudflare Web Analytics -->','<!-- unrelated -->')),
  source.replace('<body>','<body>'+snippet)
 ])assert.equal(compareDocument(source,bad,200).pass,false);
});
test('only original closing-body insertion accepted, no newline normalization of existing source',()=>{
 assert.equal(compareDocument(source,insert(source,'\n'+snippet+'\n'),200).pass,true);
 assert.equal(compareDocument(source,insert(source.replace(' source','\r\nsource'),snippet),200).pass,false);
});

test('redacted insertion diagnostics distinguish rejection without exposing any attribute values',()=>{const bad=snippet.replace(token,'PRIVATE_VALUE_EXAMPLE');const r=compareDocument(source,insert(source,bad),200);assert.equal(r.pass,false);assert.equal(r.tailInsertion,true);assert.equal(r.insertionRejection,'config_shape');assert.equal(r.insertionShape.tokenFormat,'other');assert.doesNotMatch(JSON.stringify(r),/PRIVATE_VALUE_EXAMPLE/);const extra=compareDocument(source,insert(source,snippet.replace("type='module'","type='module' onload='SENSITIVE'")),200);assert.equal(extra.insertionRejection,'unknown_attribute');assert.doesNotMatch(JSON.stringify(extra),/SENSITIVE|onload/);});

test('Pages paired comment wrapper reproduces observed 214-byte insertion without changing source',()=>{
 const pages="<!-- Cloudflare Pages Analytics --><script defer src='https://static.cloudflareinsights.com/beacon.min.js' data-cf-beacon='{\"token\": \""+token+"\"}'></script><!-- Cloudflare Pages Analytics -->";
 assert.equal(Buffer.byteLength(pages),214);
 const r=compareDocument(source,insert(source,pages),200);assert.equal(r.pass,true);assert.equal(r.comparison,'analytics-insertion-equivalent');
 for(const bad of [pages.replace('defer','defer onload="alert(1)"'),pages.replace(/<!-- Cloudflare Pages Analytics -->$/,'<!-- arbitrary -->'),pages+pages,pages.replace(token,'bad'),pages.replace('></script>','>alert(1)</script>')])assert.equal(compareDocument(source,insert(source,bad),200).pass,false);
 assert.equal(compareDocument(source,insert(source.replace('Unchanged','Changed'),pages),200).pass,false);
 assert.equal(compareDocument(source,insert(source,pages),503).pass,false);
});
