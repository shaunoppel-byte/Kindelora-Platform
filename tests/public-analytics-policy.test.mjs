import test from 'node:test';
import assert from 'node:assert/strict';
import {publicAnalyticsConfig} from '../assets/js/public-analytics-policy.mjs';
const base={origin:'https://kindelora.pages.dev',pathname:'/introducing-kindelora',consent:'granted'};
test('requires explicit consent',()=>{for(const consent of [undefined,'denied','unknown',true])assert.equal(publicAnalyticsConfig({...base,consent}),null);});
test('excludes private routes and preview hosts',()=>{for(const pathname of ['/','/index.html','/account','/wellbeing','/checkout','/finance','/login'])assert.equal(publicAnalyticsConfig({...base,pathname}),null);assert.equal(publicAnalyticsConfig({...base,origin:'https://preview.kindelora.pages.dev'}),null);});
test('fixed metadata and no automatic pageview or advertising',()=>{const d=publicAnalyticsConfig({...base,search:'?email=private',referrer:'private'});assert.deepEqual(d,{send_page_view:false,allow_google_signals:false,allow_ad_personalization_signals:false,page_location:'https://kindelora.pages.dev/introducing-kindelora',page_referrer:'',page_title:'Introducing KINDELORA'});});
