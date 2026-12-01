// Pure aggregate reporting contract. No collection, identifiers or network access.
export function journeyMetrics(source) {
  const valid = n => Number.isSafeInteger(n) && n >= 0;
  const unavailable = reason => ({status:'unavailable',reason,metrics:null});
  if (!source || source.verified !== true || !Number.isFinite(Date.parse(source.asOf)) ||
      typeof source.source !== 'string' || !source.source.trim() ||
      typeof source.period !== 'string' || !source.period.trim()) return unavailable('unverified_source');
  const pairs = {
    immediateExitRate:['immediateExits','landingSessions'],
    ctaClickThroughRate:['ctaClickedSessions','ctaExposedSessions'],
    registrationConversion:['registeredSessions','eligibleSessions'],
    checkoutAbandonment:['abandonedCheckoutSessions','resolvedCheckoutSessions'],
    paidConversion:['paidSessions','eligibleSessions'],
    scroll50Rate:['scroll50Sessions','scrollEligibleSessions'],
    averageEngagementSeconds:['engagementSeconds','engagementSessions']
  };
  const metrics = {};
  for (const [key,[numerator,denominator]] of Object.entries(pairs)) {
    const a=source[numerator], b=source[denominator];
    metrics[key]=valid(a)&&valid(b)&&b>0&&(key==='averageEngagementSeconds'||a<=b)
      ? {status:'available',value:a/b*(key==='averageEngagementSeconds'?1:100)}
      : {status:'unavailable',value:null};
  }
  return {status:'verified_source',source:source.source,period:source.period,asOf:source.asOf,metrics};
}
