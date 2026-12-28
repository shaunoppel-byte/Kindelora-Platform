import test from 'node:test';import assert from 'node:assert/strict';import {CONTENT_IDS,validFavourite} from '../wellbeing/public-favourites-policy.mjs';
test('bounded unique public catalogue',()=>{assert.equal(CONTENT_IDS.length,20);assert.equal(new Set(CONTENT_IDS).size,20);});
test('accepts explicit save and remove',()=>{for(const id of CONTENT_IDS)for(const saved of [true,false])assert.equal(validFavourite({id,saved}),true);});
test('rejects private IDs, arbitrary URLs, spoofed owner and invalid types',()=>{for(const x of [null,[],{id:'reflect-private',saved:true},{id:'https://example.com',saved:true},{id:CONTENT_IDS[0],saved:true,member_id:'other'},{id:CONTENT_IDS[0],saved:'true'}])assert.equal(validFavourite(x),false);});
