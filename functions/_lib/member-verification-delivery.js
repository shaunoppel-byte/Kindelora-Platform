// Server-only transactional email delivery for public registration.
// Fail closed until a verified Resend sender and encrypted Cloudflare secret exist.
export async function sendRegistrationVerification(env,{email,token,origin}={}){
 if(env?.PUBLIC_REGISTRATION_ENABLED!=='true'||typeof env?.RESEND_API_KEY!=='string'||!env.RESEND_API_KEY.startsWith('re_')||typeof env?.REGISTRATION_FROM_EMAIL!=='string')throw Error('Verification email is not configured');
 if(typeof email!=='string'||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||typeof token!=='string'||!/^[a-f0-9]{64}$/.test(token))throw Error('Invalid verification request');
 if(origin!=='https://kindelora.pages.dev')throw Error('Untrusted verification origin');
 const url=origin+'/plus-account.html?verify='+encodeURIComponent(token);
 const text='Welcome to KINDELORA.\n\nConfirm your email within 15 minutes to securely complete your free account registration.\n\nVerify your email: '+url+'\n\nIf you did not request this account, please ignore this email. No action is needed.\n\nA little kindness can change a day.\nKINDELORA | Oppel Enterprises Group (Pty) Ltd';
 // The validated fixed origin and 64-hex token above are the only link inputs.
 // Table layout and inline styles degrade gracefully in email clients. The
 // logo is a fixed first-party asset, never a personalised/tracking URL.
 const html=`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Verify your KINDELORA email</title></head>
<body style="margin:0;padding:0;background-color:#f6f0f5;font-family:Arial,Helvetica,sans-serif;color:#362336;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;">A little kindness starts here. Confirm your email to complete your free KINDELORA account.</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#f6f0f5" style="width:100%;background-color:#f6f0f5;">
<tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#ffffff" style="width:100%;max-width:560px;border:1px solid #e5d8e3;border-radius:18px;background-color:#ffffff;overflow:hidden;">
<tr><td align="center" bgcolor="#2b1534" style="padding:32px 20px 28px;background-color:#2b1534;border-bottom:3px solid #dfbd7c;">
<img src="${origin}/assets/email/kindelora-brand-mark.png" width="56" height="56" alt="KINDELORA logo" style="display:block;width:56px;height:56px;margin:0 auto 13px;border:0;border-radius:13px;">
<div style="font-family:Georgia,'Times New Roman',serif;font-size:25px;line-height:1.3;font-weight:bold;letter-spacing:3px;color:#f6daa0;">KINDELORA</div>
<div style="margin-top:8px;font-size:12px;line-height:1.5;color:#f3e3f0;letter-spacing:1px;">KINDNESS · ENCOURAGEMENT · BELONGING</div>
</td></tr>
<tr><td style="padding:34px 26px 28px;color:#362336;">
<p style="font-size:12px;line-height:1.4;letter-spacing:1.5px;text-transform:uppercase;color:#78546f;font-weight:bold;margin:0 0 11px;">YOUR ACCOUNT</p>
<h1 style="margin:0 0 18px;color:#33213b;font-family:Georgia,'Times New Roman',serif;font-size:30px;line-height:1.2;font-weight:normal;">Welcome to KINDELORA.</h1>
<p style="font-size:16px;line-height:1.6;margin:0 0 18px;color:#4d3b4d;">We're so glad you're here. Please confirm your email address to securely complete your free account registration.</p>
<table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:24px 0 18px;"><tr><td align="center" bgcolor="#e9c986" style="border-radius:25px;background-color:#e9c986;">
<a href="${url}" style="display:inline-block;padding:15px 26px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.25;font-weight:bold;color:#302036;text-decoration:none;border-radius:25px;">Verify My Email</a>
</td></tr></table>
<p style="margin:0 0 22px;font-size:14px;line-height:1.6;color:#5d4a5d;"><strong>This verification link expires in 15 minutes.</strong></p>
<p style="padding:16px 15px;background-color:#f8f3f8;border-left:3px solid #d3ab65;margin:0 0 18px;color:#544155;font-size:14px;line-height:1.6;">Didn't request this account? You can safely ignore this email. No action is needed.</p>
<p style="font-size:13px;line-height:1.6;color:#665366;margin:0;">If the button doesn't work, use <a href="${url}" style="color:#69466c;text-decoration:underline;font-weight:bold;">this secure verification link</a>.</p>
</td></tr>
<tr><td align="center" bgcolor="#f8f3f8" style="padding:22px 20px;border-top:1px solid #eee4ed;background-color:#f8f3f8;">
<p style="margin:0 0 8px;color:#69466c;font-family:Georgia,'Times New Roman',serif;font-size:17px;font-style:italic;line-height:1.4;">A little kindness can change a day.</p>
<p style="margin:0;color:#67566a;font-size:12px;line-height:1.6;">KINDELORA · Oppel Enterprises Group (Pty) Ltd</p>
</td></tr>
</table></td></tr></table>
</body></html>`;
 const response=await fetch('https://api.resend.com/emails',{method:'POST',signal:AbortSignal.timeout(8000),headers:{Authorization:'Bearer '+env.RESEND_API_KEY,'Content-Type':'application/json'},body:JSON.stringify({from:env.REGISTRATION_FROM_EMAIL,to:[email],subject:'Verify your KINDELORA email',text,html})});
 if(!response.ok)throw Error('Verification email delivery failed');
 const result=await response.json();
 if(typeof result?.id!=='string'||!result.id)throw Error('Verification email delivery not acknowledged');
 return {accepted:true};
}
