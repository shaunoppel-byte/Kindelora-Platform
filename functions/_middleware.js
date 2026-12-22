// KINDELORA launch guard. Public Monday page is a sanitised teaser.
// Do NOT publish premium payloads under static paths. A real PLUS entitlement
// service must replace this deny-by-default policy before paid launch.
const protectedPaths = [
  /^\/wellbeing\/(?!hub-preview\.html$|library-preview\.html$|preview\.html$|rest-preview\.html$)[^/]*premium[^/]*(?:\/|$)/i,
  /^\/api\/wellbeing(?:\/|$)/i,
  /^\/content\/motivational-monday-2026-11-16-approved\.json(?:\/|$)/i,
  /^\/(?:api\/)?(?:finance|owner-finance|admin-finance)(?:\/|$)/i,
  /^\/assets\/audio\/(?:heygen-speech-2|motivational-monday-2026-11-16-approved|motivational-monday-joanna)\.mp3$/i,
  /^\/(?:api\/)?(?:plus|premium|members)(?:\/|$)/i,
  /^\/assets\/(?:plus|premium|members)(?:\/|$)/i
];
export async function onRequest(context) {
  const rawPath = new URL(context.request.url).pathname;
  // Decode once for matching: percent-encoded path segments must not bypass
  // PLUS namespace protection. Fail closed on malformed path encodings.
  // Reject ambiguous encoded separators and double encoding before any routing.
  if (/%(?:2f|5c|25|00)/i.test(rawPath)) return new Response('Invalid request path.', {status: 400, headers: {'Cache-Control':'no-store, private'}});
  let path;
  try { path = decodeURIComponent(rawPath); }
  catch { return new Response('Invalid request path.', {status: 400, headers: {'Cache-Control':'no-store, private'}}); }
  // Repeated encoding is ambiguous across proxies; deny instead of passing
  // a potentially protected path through to the static asset handler.
  if (/%(?:2f|5c|25|00)/i.test(path)) return new Response('Invalid request path.', {status: 400, headers: {'Cache-Control':'no-store, private'}});
  // Local browser QA fixtures are not public customer routes.
  if (/^\/qa\/cx-(?:original-homepage|homepage-candidate)(?:\.html)?\/?$/i.test(path)) {
    return new Response('Not found.', {status:404, headers:{'Cache-Control':'no-store, private','X-Robots-Tag':'noindex, nofollow'}});
  }
  // Exact legacy campaign aliases only; no user-controlled redirect target or query forwarding.
  const campaign = /^\/discover\/(tiktok|facebook|instagram|whatsapp)(?:\/index\.html|\/)?$/.exec(path);
  if (campaign && ['GET','HEAD'].includes(context.request.method)) {
    return new Response(null,{status:302,headers:{Location:'/discover-'+campaign[1]+'.html','Cache-Control':'no-store'}});
  }
  // Public, non-sensitive readiness endpoint. Never exposes member data or secrets.
  // Merchant activation was confirmed by the founder on 2026-11-19. Checkout remains disabled until server-side payment and entitlement verification exist.
  if (path === '/api/plus/status') {
    const env=context.env||{};
    const configured=['KINDELORA_PLUS_CHECKOUT_RELEASE_APPROVED','PAYFAST_LIVE_CHECKOUT_ENABLED','PAYFAST_LIVE_ITN_ENABLED','PAYFAST_LIVE_RECURRING_VERIFIED','PAYFAST_LIVE_INITIAL_RECURRING_LINK_ENABLED','PAYFAST_LIVE_RENEWAL_ITN_ENABLED'].every(k=>env[k]==='true');
    return new Response(JSON.stringify({
      checkoutAvailable: configured,
      membershipVerificationAvailable: false,
      paymentProvider: 'PayFast',
      status: configured?'commercial_release_configured':'pending_secure_payment_integration'
    }), {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store, private',
        'X-Content-Type-Options': 'nosniff'
      }
    });
  }
  // Safe route probe: GET never initiates checkout. Return JSON here so a
  // deployed middleware version can be distinguished from legacy PLUS guards.
  if (path === '/api/plus/sandbox-checkout' && context.request.method === 'GET') {
    return new Response(JSON.stringify({ok:false,reason:'method_not_allowed',route:'sandbox_checkout',probe:'middleware_v2'}), {
      status:405,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store, private','Allow':'POST','X-Content-Type-Options':'nosniff'}
    });
  }
  // Route payment-initiation requests to their dedicated server-side handler.
  // This does NOT authorize a payment: checkout.js remains fail-closed until
  // signed requests, verified ITNs, durable orders and entitlements are ready.
  // Do not allow the public status endpoint to imply that checkout is enabled.
  if ((path === '/api/wellbeing/catalogue' && context.request.method === 'GET') ||
      (path === '/api/wellbeing/audio' && context.request.method === 'GET') ||
      (path === '/api/wellbeing/session' && context.request.method === 'GET') ||
      (path === '/api/wellbeing/access' && context.request.method === 'GET') ||
      (path === '/api/reflect/vault' && ['GET','PUT','DELETE'].includes(context.request.method)) ||
      (path === '/api/reflect/entries' && ['GET','POST','DELETE'].includes(context.request.method)) ||
      (path === '/api/reflect/entry' && context.request.method === 'POST') ||
      (path === '/api/plus/subscription' && context.request.method === 'GET') ||
      (path === '/api/plus/entitlement' && context.request.method === 'GET') ||
      (path === '/api/plus/schema-readiness' && context.request.method === 'GET') ||
      (path === '/api/plus/checkout' && ['GET', 'POST'].includes(context.request.method)) ||
      (path === '/api/plus/sandbox-checkout' && ['GET', 'POST'].includes(context.request.method)) ||
      (path === '/api/plus/payfast-itn' && context.request.method === 'POST') ||
      (path === '/api/plus/payfast-live-itn' && context.request.method === 'POST')) {
    return context.next();
  }
  // Only opt-in, isolated synthetic preview journal pages can request audio.
  // Preserve the global denial on production, aliases and every other page.
  if (rawPath === '/wellbeing/reflect-journal' && context.request.method === 'GET' &&
      /^https:\/\/[a-f0-9]{8}\.kindelora\.pages\.dev$/.test(new URL(context.request.url).origin) &&
      context.env?.REFLECT_PREVIEW_MODE === 'synthetic-only' &&
      context.env.REFLECT_VOICE_PREVIEW === 'synthetic-only' && context.env.DB &&
      !context.env.PAYFAST_SANDBOX_DB && !context.env.REPORT_INTAKE_DB) {
    const response = await context.next();
    const policy = response.headers.get('content-security-policy');
    const permissions = response.headers.get('permissions-policy');
    if (response.status !== 200 || !response.headers.get('content-type')?.startsWith('text/html') ||
        !policy || /media-src/i.test(policy) || !permissions?.includes('microphone=()')) return response;
    const headers = new Headers(response.headers);
    headers.set('Permissions-Policy', permissions.replace('microphone=()', 'microphone=(self)'));
    headers.set('Content-Security-Policy', policy + '; media-src blob:');
    headers.set('Cache-Control', 'private, no-store');
    return new Response(response.body, {status: response.status, headers});
  }
  if (!protectedPaths.some(re => re.test(path))) return context.next();
  return new Response("KINDELORA PLUS access requires verified membership.", {
    status: 403,
    headers: {"Content-Type":"text/plain; charset=utf-8","Cache-Control":"no-store, private","X-Robots-Tag":"noindex, nofollow"}
  });
}
