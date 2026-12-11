import test from "node:test";
import assert from "node:assert/strict";
import {createSampleExportLink} from "./keepsake-export-link.mjs";
import {createKeepsakeDemo} from "./keepsakes-demo.mjs";
import {createKeepsakeController} from "../reflect-keepsake-controller.mjs";
import {renderApprovedKeepsake} from "../reflect-keepsake-print.mjs";
async function runCases(make,render,makeDemo,makeController){
 const assert=x=>{if(!x)throw Error("keepsake export assertion")},reject=async f=>{let ok=false;try{await f()}catch{ok=true}assert(ok)};let n=0;const test=async f=>{await f();n++};
 const fixture=()=>{let calls=[],revoked=[],blobs=[];const link=make({makeBlob:s=>{blobs.push(s);return s},createURL:s=>{const u="blob:fixture/"+(calls.length+1);calls.push(u);return u},revokeURL:u=>revoked.push(u)});return {link,calls,revoked,blobs}};
 const demo=()=>makeDemo({makeController,renderPrint:p=>render(p,{fictionalSample:true})});
 async function prepare(d,ids=["s1","s3"],mode="life-story"){await d.begin({mode,selectedIds:ids});await d.review();await d.approve();return d.prepare({confirmed:true,privacyAcknowledged:true})}
 await test(async()=>{const x=fixture();assert(x.calls.length===0);await reject(()=>x.link.prepare(null));assert(x.calls.length===0)});
 await test(async()=>{const x=fixture(),d=demo();await d.begin({selectedIds:["s1"]});await reject(()=>x.link.prepare(d.snapshot()));assert(x.calls.length===0)});
 await test(async()=>{const x=fixture(),d=demo();await d.begin({selectedIds:["s1"]});await d.review();await d.approve();await reject(()=>d.prepare({confirmed:true,privacyAcknowledged:false}));assert(x.calls.length===0)});
 await test(async()=>{const x=fixture(),p=await prepare(demo());const l=x.link.prepare(p);assert(l.filename==="REFLECT-Fictional-Keepsake.html"&&l.url==="blob:fixture/1"&&x.blobs[0]===p.markup&&p.markup.includes("FICTIONAL ENGINEERING SAMPLE")&&p.markup.includes("Printed or saved copies are outside the journal vault."))});
 await test(async()=>{const x=fixture(),p=await prepare(demo());x.link.prepare(p);x.link.prepare(p);assert(x.calls.length===1)});
 await test(async()=>{const x=fixture();x.link.prepare(await prepare(demo()));x.link.clear();x.link.clear();assert(x.revoked.length===1&&x.revoked[0]===x.calls[0])});
 await test(async()=>{const x=fixture();x.link.prepare(await prepare(demo()));x.link.prepare(await prepare(demo(),["s2"]));assert(x.calls.length===2&&x.revoked[0]===x.calls[0])});
 await test(async()=>{const x=fixture(),p=await prepare(demo());x.link.prepare(p);x.link.close();await reject(()=>x.link.prepare(p));assert(x.revoked.length===1)});
 await test(async()=>{const x=fixture(),p=await prepare(demo(),["s1","s2"],"year-in-reflection");x.link.prepare(p);assert(p.markup.includes("MY YEAR IN REFLECTION · 2026")&&!p.markup.includes("summer garden")&&p.markup.includes("quiet morning"))});
 await test(async()=>{const x=fixture();await reject(()=>x.link.prepare({document:{phase:"approved"},markup:"<!doctype html><p>not labelled</p>"}));assert(x.calls.length===0)});
 await test(async()=>{const x=fixture(),p=await prepare(demo());await reject(()=>x.link.prepare({...p,document:{...p.document,phase:"draft"}}))});
 await test(async()=>{const p=await prepare(demo());const x=make({makeBlob:s=>s,createURL:()=>"https://example.invalid",revokeURL:()=>{}});await reject(()=>x.prepare(p))});
 await test(async()=>{const x=fixture(),p=await prepare(demo());await reject(()=>x.link.prepare({...p,markup:"<!doctype html>FICTIONAL ENGINEERING SAMPLE"+"x".repeat(300001)}))});
 return n;
}
test("13 fictional export lifecycle cases",async()=>assert.equal(await runCases(createSampleExportLink,renderApprovedKeepsake,createKeepsakeDemo,createKeepsakeController),13));
