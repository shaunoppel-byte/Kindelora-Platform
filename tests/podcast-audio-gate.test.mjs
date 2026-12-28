import test from 'node:test';import assert from 'node:assert/strict';import {servePodcast} from '../functions/api/public/podcast-audio.js';
test('empty release manifest denies arbitrary audio',async()=>{const r=await servePodcast({request:new Request('https://example.test/api/public/podcast-audio?id=unreleased'),env:{}});assert.equal(r.status,404);});
test('duplicate query rejected',async()=>{const r=await servePodcast({request:new Request('https://example.test/api/public/podcast-audio?id=a&id=b'),env:{}});assert.equal(r.status,400);});
