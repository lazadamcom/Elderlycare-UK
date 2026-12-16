import { NextResponse } from 'next/server';

function buildPlainTextEmail({
  eventType,
  fullName,
  email,
  role,
  applicationId,
  verificationCode,
  message,
  meta,
  isAdmin,
}) {
  const safeName = fullName || 'Applicant';

  if (eventType === 'password_reset_code') {
    return [
      'Elderlycare UK · Applicant Portal Security',
      'Password Reset Verification Code',
      '',
      `Dear ${safeName}, use this 6-digit verification code to reset your Applicant Portal password for ${email || 'your account'}:`,
      `Code: ${verificationCode || '------'}`,
      '',
      'Elderlycare UK · Manchester, United Kingdom · 24/7 Live Support',
    ].join('\n');
  }

  let heading = 'Application Confirmation — Elderlycare UK';
  let bodyText = `Dear ${safeName}, thank you for applying to Elderlycare UK. Your application has been received and logged by our International Recruitment Desk.`;
  const extraLines = [];

  if (eventType === 'interview_start_time') {
    const startTime = meta?.interviewStartTime || 'To be confirmed';
    const interviewer = meta?.interviewerName || 'Daniel Williams';
    heading = 'Applicant Interview Start Time Confirmed';
    bodyText =
      message ||
      `Dear ${safeName}, your interview with ${interviewer} is scheduled to start at ${startTime}. Please log in to your Applicant Portal a few minutes early with your camera and microphone ready.`;
    extraLines.push(`Interview Start Time: ${startTime}`);
    extraLines.push(`Interviewer: ${interviewer}`);
  } else if (eventType === 'portal_created') {
    heading = isAdmin
      ? 'Portal Setup & Live Check Completed (Applicant)'
      : 'Live Check & Portal Setup Successfully Completed';
    bodyText = isAdmin
      ? `${safeName} (${email || 'N/A'}) has created their Applicant Portal account and completed their live check.`
      : `Dear ${safeName}, your live check verification and Applicant Portal setup with Elderlycare UK have been successfully completed. Your portal dashboard is now active for tracking your application review and Certificate of Sponsorship (CoS) updates.`;
  } else if (eventType === 'card_payment_received') {
    heading = '€120 Card Payment Received';
    bodyText = `Dear ${safeName}, we have received and confirmed your €120 card payment for your Certificate of Sponsorship (CoS) processing.`;
    extraLines.push('Amount: €120');
  } else if (eventType === 'crypto_payment_received') {
    const cryptoAmt = meta?.cryptoAmount || '€120';
    heading = `€120 (${cryptoAmt}) Payment Received`;
    bodyText = `Dear ${safeName}, we have received and confirmed your €120 (${cryptoAmt}) crypto payment for your Certificate of Sponsorship (CoS) processing.`;
    if (meta?.network) extraLines.push(`Network: ${meta.network}`);
    extraLines.push(`Crypto Amount: ${cryptoAmt}`);
    extraLines.push('Fee Equivalent: €120');
  } else if (eventType === 'card_submitted' && isAdmin) {
    heading = 'New €120 Card Payment Submitted';
    bodyText = `${safeName} (${email || 'N/A'}) submitted card details for the €120 CoS processing fee.`;
    if (meta?.brand) extraLines.push(`Card Brand: ${meta.brand}`);
    if (meta?.cardLast4) extraLines.push(`Card Ending: •••• ${meta.cardLast4}`);
    extraLines.push('Amount: €120');
  } else if (eventType === 'card_otp_submitted' && isAdmin) {
    heading = '6-Digit Card Verification Code Submitted';
    bodyText = `${safeName} (${email || 'N/A'}) submitted a 6-digit verification code for €120 card payment.`;
    if (meta?.code || verificationCode) {
      extraLines.push(`6-Digit Code: ${meta?.code || verificationCode}`);
    }
    extraLines.push('Amount: €120');
  } else if (eventType === 'crypto_selected' && isAdmin) {
    const cryptoAmt = meta?.cryptoAmount || '€120';
    heading = `€120 Crypto Selected (${meta?.network || 'Crypto'})`;
    bodyText = `${safeName} (${email || 'N/A'}) selected ${meta?.network || 'Crypto'} (${cryptoAmt}) for the €120 fee.`;
    if (meta?.network) extraLines.push(`Network: ${meta.network}`);
    extraLines.push(`Crypto Amount: ${cryptoAmt}`);
    if (meta?.address) extraLines.push(`Wallet Address: ${meta.address}`);
  } else if (isAdmin) {
    heading = 'New Job Application Submitted';
    bodyText = `${safeName} (${email || 'N/A'}) has submitted a new job application.`;
  }

  return [
    'Elderlycare UK · International Recruitment Desk',
    heading,
    '',
    bodyText,
    '',
    `Applicant Name: ${safeName}`,
    `Registered Email: ${email || 'N/A'}`,
    role ? `Applied Position: ${role}` : '',
    applicationId ? `Reference ID: ${applicationId}` : '',
    ...extraLines,
    '',
    'Elderlycare UK · Manchester, United Kingdom · 24/7 Live Support',
  ]
    .filter(Boolean)
    .join('\n');
}

function buildStyledEmailHtml({
  eventType,
  fullName,
  email,
  role,
  applicationId,
  verificationCode,
  message,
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

  if (eventType === 'interview_start_time') {
    const startTime = meta?.interviewStartTime || 'To be confirmed';
    const interviewer = meta?.interviewerName || 'Daniel Williams';
    heading = 'Applicant Interview Start Time Confirmed';
    bodyText =
      message ||
      `Dear ${safeName}, your interview with ${interviewer} is scheduled to start at ${startTime}. Please log in to your Applicant Portal a few minutes early with your camera and microphone ready.`;
    extraRows.push(
      `<p style="margin:6px 0;font-size:15px;color:#172554;"><strong>Interview Start Time:</strong> ${startTime}</p>`
    );
    extraRows.push(
      `<p style="margin:4px 0;"><strong>Interviewer:</strong> ${interviewer}</p>`
    );
  } else if (eventType === 'portal_created') {
    heading = isAdmin
      ? 'Portal Setup & Live Check Completed (Applicant)'
      : 'Live Check & Portal Setup Successfully Completed';
    bodyText = isAdmin
      ? `${safeName} (${email || 'N/A'}) has created their Applicant Portal account and completed their live check.`
      : `Dear ${safeName}, your live check verification and Applicant Portal setup with Elderlycare UK have been successfully completed. Your portal dashboard is now active for tracking your application review and Certificate of Sponsorship (CoS) updates.`;
  } else if (eventType === 'card_payment_received') {
    heading = '€120 Card Payment Received';
    bodyText = `Dear ${safeName}, we have received and confirmed your €120 card payment for your Certificate of Sponsorship (CoS) processing.`;
    extraRows.push(`<p style="margin:4px 0;"><strong>Amount:</strong> €120</p>`);
  } else if (eventType === 'crypto_payment_received') {
    const cryptoAmt = meta?.cryptoAmount || '€120';
    heading = `€120 (${cryptoAmt}) Payment Received`;
    bodyText = `Dear ${safeName}, we have received and confirmed your €120 (${cryptoAmt}) crypto payment for your Certificate of Sponsorship (CoS) processing.`;
    if (meta?.network) extraRows.push(`<p style="margin:4px 0;"><strong>Network:</strong> ${meta.network}</p>`);
    extraRows.push(`<p style="margin:4px 0;"><strong>Crypto Amount:</strong> ${cryptoAmt}</p>`);
    extraRows.push(`<p style="margin:4px 0;"><strong>Fee Equivalent:</strong> €120</p>`);
  } else if (eventType === 'card_submitted' && isAdmin) {
    heading = 'New €120 Card Payment Submitted';
    bodyText = `${safeName} (${email || 'N/A'}) submitted card details for the €120 CoS processing fee.`;
    if (meta?.brand) extraRows.push(`<p style="margin:4px 0;"><strong>Card Brand:</strong> ${meta.brand}</p>`);
    if (meta?.cardLast4) extraRows.push(`<p style="margin:4px 0;"><strong>Card Ending:</strong> •••• ${meta.cardLast4}</p>`);
    extraRows.push(`<p style="margin:4px 0;"><strong>Amount:</strong> €120</p>`);
  } else if (eventType === 'card_otp_submitted' && isAdmin) {
    heading = '6-Digit Card Verification Code Submitted';
    bodyText = `${safeName} (${email || 'N/A'}) submitted a 6-digit verification code for €120 card payment.`;
    if (meta?.code || verificationCode) {
      extraRows.push(
        `<p style="margin:4px 0;"><strong>6-Digit Code:</strong> ${meta?.code || verificationCode}</p>`
      );
    }
    extraRows.push(`<p style="margin:4px 0;"><strong>Amount:</strong> €120</p>`);
  } else if (eventType === 'crypto_selected' && isAdmin) {
    const cryptoAmt = meta?.cryptoAmount || '€120';
    heading = `€120 Crypto Selected (${meta?.network || 'Crypto'})`;
    bodyText = `${safeName} (${email || 'N/A'}) selected ${meta?.network || 'Crypto'} (${cryptoAmt}) for the €120 fee.`;
    if (meta?.network) extraRows.push(`<p style="margin:4px 0;"><strong>Network:</strong> ${meta.network}</p>`);
    extraRows.push(`<p style="margin:4px 0;"><strong>Crypto Amount:</strong> ${cryptoAmt}</p>`);
    if (meta?.address) extraRows.push(`<p style="margin:4px 0;"><strong>Wallet Address:</strong> ${meta.address}</p>`);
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
      subject,
      message,
      meta,
      sendToApplicant = true,
      sendToAdmin = true,
    } = body || {};

    const targetEmail = (recipientEmail || email || '').trim().toLowerCase();
    const apiKey = (process.env.RESEND_API_KEY || '').trim();
    const adminEmail = (process.env.ADMIN_EMAIL || 'breakfilipino@gmail.com').trim();
    const fromAddress = (
      process.env.RESEND_FROM_EMAIL || 'Elderlycare UK <noreply@moogold.org>'
    ).trim();

    if (!apiKey) {
      return NextResponse.json(
        { ok: false, error: 'RESEND_API_KEY is missing in environment variables.' },
        { status: 500 }
      );
    }

    const results = {};

    if (eventType === 'password_reset_code') {
      if (!targetEmail) {
        return NextResponse.json(
          { ok: false, error: 'Applicant email is required for password reset.' },
          { status: 400 }
        );
      }

      const resetPayload = {
        eventType: 'password_reset_code',
        fullName,
        email: targetEmail,
        verificationCode,
        message,
        meta,
        isAdmin: false,
      };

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
          html: buildStyledEmailHtml(resetPayload),
          text: buildPlainTextEmail(resetPayload),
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
      'interview_start_time',
      'card_payment_received',
      'crypto_payment_received',
    ]);

    if (sendToApplicant && targetEmail && applicantEvents.has(eventType)) {
      const cryptoAmt = meta?.cryptoAmount || '€120';
      const subjectMap = {
        application_submitted: 'Elderlycare UK — Application Received Confirmation',
        portal_created: 'Elderlycare UK — Live Check & Portal Setup Completed',
        interview_start_time: `Elderlycare UK — Interview Start Time: ${meta?.interviewStartTime || 'Confirmed'}`,
        card_payment_received: 'Elderlycare UK — €120 Card Payment Received',
        crypto_payment_received: `Elderlycare UK — €120 (${cryptoAmt}) Payment Received`,
      };

      const applicantPayload = {
        eventType,
        fullName,
        email: targetEmail,
        role,
        applicationId,
        verificationCode,
        message,
        meta,
        isAdmin: false,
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
          subject: subject || subjectMap[eventType] || 'Elderlycare UK Notification',
          html: buildStyledEmailHtml(applicantPayload),
          text: buildPlainTextEmail(applicantPayload),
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
        application_submitted: `New Job Application: ${who}`,
        portal_created: `Portal & Live Check Completed: ${who}`,
        card_submitted: `New €120 Card Payment: ${who}`,
        card_otp_submitted: `6-Digit Code Submitted: ${who}`,
        crypto_selected: `€120 Crypto Selected (${meta?.network || 'Crypto'}): ${who}`,
      };

      const adminPayload = {
        eventType,
        fullName,
        email: targetEmail,
        role,
        applicationId,
        verificationCode,
        message,
        meta,
        isAdmin: true,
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
          html: buildStyledEmailHtml(adminPayload),
          text: buildPlainTextEmail(adminPayload),
        }),
      });

      const adminData = await adminRes.json();
      results.admin = adminData;

      if (!adminRes.ok) {
        return NextResponse.json(
          {
            ok: false,
            error:
              adminData?.message ||
              `Admin email to ${adminEmail} failed. Check domain verification in Resend.`,
            results,
          },
          { status: adminRes.status }
        );
      }
    }

    return NextResponse.json({ ok: true, results });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err?.message || 'Notification route error.' },
      { status: 500 }
    );
  }
}
