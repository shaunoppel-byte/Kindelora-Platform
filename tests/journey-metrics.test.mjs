import test from 'node:test';
import assert from 'node:assert/strict';
import {journeyMetrics} from '../assets/js/journey-metrics.mjs';
const base={verified:true,source:'test_fixture',period:'week',asOf:'2026-12-01T00:00:00Z'};
test('unverified data fails closed',()=>assert.equal(journeyMetrics({...base,verified:false}).status,'unavailable'));
test('zero numerator is real zero only with positive denominator',()=>{
 const m=journeyMetrics({...base,immediateExits:0,landingSessions:10,ctaClickedSessions:0,ctaExposedSessions:0}).metrics;
 assert.equal(m.immediateExitRate.value,0);assert.equal(m.ctaClickThroughRate.value,null);
});
test('invalid ratios and missing values unavailable',()=>{
 const m=journeyMetrics({...base,paidSessions:11,eligibleSessions:10}).metrics;
 assert.equal(m.paidConversion.value,null);assert.equal(m.registrationConversion.value,null);
});
test('percentages and engagement units',()=>{
 const m=journeyMetrics({...base,ctaClickedSessions:2,ctaExposedSessions:8,engagementSeconds:120,engagementSessions:2}).metrics;
 assert.equal(m.ctaClickThroughRate.value,25);assert.equal(m.averageEngagementSeconds.value,60);
});
