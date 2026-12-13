import { NextResponse } from 'next/server';

function buildStyledEmailHtml({
  eventType,
  fullName,
  email,
  role,
  applicationId,
  verificationCode,
  meta,
  isAdmin,
}) {
  const safeName = fullName || 'Applicant';

  if (eventType === 'password_reset_code') {
    return `
      <div style="background:#f1f5f9;padding:24px;font-family:Arial,Helvetica,sans-serif;color:#0f172a;">
        <div style="max-width:580px;margin:0 auto;background:#ffffff;border:1px solid #cbd5e1;border-radius:14px;overflow:hidden;">
          <div style="background:#172554;color:#ffffff;padding:22px 24px;">
            <div style="font-size:11px;font-weight:700;letter-spacing:0.1em;text-transform:uppercase;color:#93c5fd;">
              Elderlycare UK · Applicant Portal Security
            </div>
            <h1 style="margin:8px 0 0;font-size:20px;line-height:1.3;font-weight:700;">
              Password Reset Verification Code
            </h1>
          </div>
          <div style="padding:24px;font-size:14px;line-height:1.65;color:#334155;">
            <p style="margin:0 0 16px;">
              Dear ${safeName}, use the 6-digit verification code below to reset your Applicant Portal password for <strong>${email}</strong>:
            </p>
            <div style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:10px;padding:18px;margin:16px 0;text-align:center;">
              <span style="font-size:28px;font-weight:800;letter-spacing:0.25em;color:#172554;">
                ${verificationCode || '------'}
              </span>
            </div>
            <p style="margin:16px 0 0;font-size:12px;color:#64748b;">
              Elderlycare UK · Manchester, United Kingdom · 24/7 Live Support
            </p>
          </div>
        </div>
      </div>
    `;
  }

  let heading = 'Application Confirmation — Elderlycare UK';
  let bodyText = `Dear ${safeName}, thank you for applying to Elderlycare UK. Your application has been received and logged by our International Recruitment Desk.`;
  const extraRows = [];

  if (eventType === 'portal_created') {
    heading = isAdmin
      ? 'Portal Setup & Live Check Completed (Applicant)'
      : 'Live Check & Portal Setup Successfully Completed';
    bodyText = isAdmin
      ? `${safeName} (${email || 'N/A'}) has created their Applicant Portal account and completed their live check.`
      : `Dear ${safeName}, your live check verification and Applicant Portal setup with Elderlycare UK have been successfully completed. Your portal dashboard is now active for tracking your application review and Certificate of Sponsorship (CoS) updates.`;
  } else if (eventType === 'card_submitted') {
    heading = isAdmin
      ? 'New €120 Card Payment Submitted'
      : '€120 Card Payment Submission Received';
    bodyText = isAdmin
      ? `${safeName} (${email || 'N/A'}) submitted card details for the €120 CoS processing fee.`
      : `Dear ${safeName}, we received your €120 card payment details for the CoS processing fee. Please complete your 6-digit verification step in the portal.`;
    if (meta?.brand) extraRows.push(`<p style="margin:4px 0;"><strong>Card Brand:</strong> ${meta.brand}</p>`);
    if (meta?.cardLast4) extraRows.push(`<p style="margin:4px 0;"><strong>Card Ending:</strong> •••• ${meta.cardLast4}</p>`);
    extraRows.push(`<p style="margin:4px 0;"><strong>Amount:</strong> €120</p>`);
  } else if (eventType === 'card_otp_submitted') {
    heading = isAdmin
      ? '6-Digit Card Verification Code Submitted'
      : 'Verification Code Submitted';
    bodyText = isAdmin
      ? `${safeName} (${email || 'N/A'}) submitted a 6-digit verification code for €120 card payment.`
      : `Dear ${safeName}, your 6-digit verification code has been submitted for verification.`;
    if (isAdmin && (meta?.code || verificationCode)) {
      extraRows.push(
        `<p style="margin:4px 0;"><strong>6-Digit Code:</strong> ${meta?.code || verificationCode}</p>`
      );
    }
    extraRows.push(`<p style="margin:4px 0;"><strong>Amount:</strong> €120</p>`);
  } else if (eventType === 'crypto_selected') {
    heading = isAdmin
      ? `€120 Crypto Selected (${meta?.network || 'Crypto'})`
      : `€120 Crypto Payment Details (${meta?.network || 'Crypto'})`;
    bodyText = isAdmin
      ? `${safeName} (${email || 'N/A'}) selected ${meta?.network || 'Crypto'} for the €120 fee.`
      : `Dear ${safeName}, please send €120 equivalent to the selected ${meta?.network || 'Crypto'} wallet address below.`;
    if (meta?.network) extraRows.push(`<p style="margin:4px 0;"><strong>Network:</strong> ${meta.network}</p>`);
    if (meta?.address) extraRows.push(`<p style="margin:4px 0;"><strong>Wallet Address:</strong> ${meta.address}</p>`);
    extraRows.push(`<p style="margin:4px 0;"><strong>Amount:</strong> €120</p>`);
  } else if (eventType === 'card_decision') {
    const decisionLabel = String(meta?.action || 'updated').replace(/_/g, ' ').toUpperCase();
    heading = `€120 Card Payment Status: ${decisionLabel}`;
    bodyText =
      meta?.message ||
      `Dear ${safeName}, your €120 card payment status has been updated to ${decisionLabel}.`;
    extraRows.push(`<p style="margin:4px 0;"><strong>Status:</strong> ${decisionLabel}</p>`);
    extraRows.push(`<p style="margin:4px 0;"><strong>Amount:</strong> €120</p>`);
  } else if (isAdmin) {
    heading = 'New Job Application Submitted';
    bodyText = `${safeName} (${email || 'N/A'}) has submitted a new job application.`;
  }

  return `
    <div style="background:#f1f5f9;padding:24px;font-family:Arial,Helvetica,sans-serif;color:#0f172a;">
      <div style="max-width:580px;margin:0 auto;background:#ffffff;border:1px solid #cbd5e1;border-radius:14px;overflow:hidden;">
        <div style="background:#172554;color:#ffffff;padding:22px 24px;">
          <div style="font-size:11px;font-weight:700;letter-spacing:0.1em;text-transform:uppercase;color:#93c5fd;">
            Elderlycare UK · International Recruitment Desk
          </div>
          <h1 style="margin:8px 0 0;font-size:20px;line-height:1.3;font-weight:700;">
            ${heading}
          </h1>
        </div>
        <div style="padding:24px;font-size:14px;line-height:1.65;color:#334155;">
          <p style="margin:0 0 16px;">${bodyText}</p>
          <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:14px 16px;margin:16px 0;font-size:13px;color:#0f172a;">
            <p style="margin:4px 0;"><strong>Applicant Name:</strong> ${safeName}</p>
            <p style="margin:4px 0;"><strong>Registered Email:</strong> ${email || 'N/A'}</p>
            ${role ? `<p style="margin:4px 0;"><strong>Applied Position:</strong> ${role}</p>` : ''}
            ${applicationId ? `<p style="margin:4px 0;"><strong>Reference ID:</strong> ${applicationId}</p>` : ''}
            ${extraRows.join('')}
          </div>
          <p style="margin:16px 0 0;font-size:12px;color:#64748b;">
            Elderlycare UK · Manchester, United Kingdom · 24/7 Live Support
          </p>
        </div>
      </div>
    </div>
  `;
}

export async function POST(req) {
  try {
    const body = await req.json();
    const {
      eventType = 'application_submitted',
      email,
      recipientEmail,
      fullName,
      applicationId,
      role,
      verificationCode,
      meta,
      sendToApplicant = true,
      sendToAdmin = true,
    } = body || {};

    const targetEmail = (recipientEmail || email || '').trim().toLowerCase();
    const apiKey = process.env.RESEND_API_KEY;
    const adminEmail = process.env.ADMIN_EMAIL || 'breakfilipino@gmail.com';
    const fromAddress =
      process.env.RESEND_FROM_EMAIL || 'Elderlycare UK <noreply@elderlycareuk.org>';

    if (!apiKey) {
      return NextResponse.json(
        { ok: false, error: 'RESEND_API_KEY is missing in environment variables.' },
        { status: 500 }
      );
    }

    const results = {};

    // 1. Password Reset 6-Digit Code — Applicant ONLY (never sent to Admin)
    if (eventType === 'password_reset_code') {
      if (!targetEmail) {
        return NextResponse.json(
          { ok: false, error: 'Applicant email is required for password reset.' },
          { status: 400 }
        );
      }

      const resetRes = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: fromAddress,
          to: [targetEmail],
          subject: 'Elderlycare UK — 6-Digit Password Reset Code',
          html: buildStyledEmailHtml({
            eventType: 'password_reset_code',
            fullName,
            email: targetEmail,
            verificationCode,
            meta,
            isAdmin: false,
          }),
        }),
      });

      const resetData = await resetRes.json();
      if (!resetRes.ok) {
        return NextResponse.json(
          { ok: false, error: resetData?.message || 'Failed to send reset code email.', details: resetData },
          { status: resetRes.status }
        );
      }

      return NextResponse.json({ ok: true, results: { applicant: resetData } });
    }

    const adminEvents = new Set([
      'application_submitted',
      'portal_created',
      'card_submitted',
      'card_otp_submitted',
      'crypto_selected',
    ]);

    const applicantEvents = new Set([
      'application_submitted',
      'portal_created',
      'card_submitted',
      'card_otp_submitted',
      'crypto_selected',
      'card_decision',
    ]);

    if (sendToApplicant && targetEmail && applicantEvents.has(eventType)) {
      const subjectMap = {
        portal_created: 'Elderlycare UK — Live Check & Portal Setup Completed',
        card_submitted: 'Elderlycare UK — €120 Card Payment Received',
        card_otp_submitted: 'Elderlycare UK — Verification Code Submitted',
        crypto_selected: `Elderlycare UK — €120 ${meta?.network || 'Crypto'} Payment Details`,
        card_decision: `Elderlycare UK — €120 Card Status: ${String(meta?.action || 'Updated').replace(/_/g, ' ').toUpperCase()}`,
        application_submitted: 'Elderlycare UK — Application Received Confirmation',
      };

      const applicantRes = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: fromAddress,
          to: [targetEmail],
          subject: subjectMap[eventType] || 'Elderlycare UK Notification',
          html: buildStyledEmailHtml({
            eventType,
            fullName,
            email: targetEmail,
            role,
            applicationId,
            verificationCode,
            meta,
            isAdmin: false,
          }),
        }),
      });

      const applicantData = await applicantRes.json();
      results.applicant = applicantData;

      if (!applicantRes.ok) {
        return NextResponse.json(
          {
            ok: false,
            error:
              applicantData?.message ||
              'Applicant email rejected. Verify RESEND_FROM_EMAIL domain in Resend.',
            results,
          },
          { status: applicantRes.status }
        );
      }
    }

    if (sendToAdmin && adminEmail && adminEvents.has(eventType)) {
      const who = fullName || targetEmail || 'Applicant';
      const adminSubjectMap = {
        portal_created: `Portal & Live Check Completed: ${who}`,
        card_submitted: `New €120 Card Payment: ${who}`,
        card_otp_submitted: `6-Digit Code Submitted: ${who}`,
        crypto_selected: `€120 Crypto Selected (${meta?.network || 'Crypto'}): ${who}`,
        application_submitted: `New Job Application: ${who}`,
      };

      const adminRes = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: fromAddress,
          to: [adminEmail],
          subject: adminSubjectMap[eventType] || `Admin Notice: ${who}`,
          html: buildStyledEmailHtml({
            eventType,
            fullName,
            email: targetEmail,
            role,
            applicationId,
            verificationCode,
            meta,
            isAdmin: true,
          }),
        }),
      });
      results.admin = await adminRes.json();
    }

    return NextResponse.json({ ok: true, results });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err?.message || 'Notification route error.' },
      { status: 500 }
    );
  }
}
