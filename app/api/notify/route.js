import { NextResponse } from 'next/server';

function buildStyledEmailHtml({
  eventType,
  fullName,
  email,
  role,
  applicationId,
  verificationCode,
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

  const isPortalCreated = eventType === 'portal_created';

  const heading = isAdmin
    ? isPortalCreated
      ? 'Portal Setup & Live Check Completed (Applicant)'
      : 'New Job Application Submitted'
    : isPortalCreated
      ? 'Live Check & Portal Setup Successfully Completed'
      : 'Application Confirmation — Elderlycare UK';

  const bodyText = isAdmin
    ? isPortalCreated
      ? `${safeName} (${email || 'N/A'}) has created their Applicant Portal account and completed their live check.`
      : `${safeName} (${email || 'N/A'}) has submitted a new job application.`
    : isPortalCreated
      ? `Dear ${safeName}, your live check verification and Applicant Portal setup with Elderlycare UK have been successfully completed. Your portal dashboard is now active for tracking your application review and Certificate of Sponsorship (CoS) updates.`
      : `Dear ${safeName}, thank you for applying to Elderlycare UK. Your application has been received and logged by our International Recruitment Desk. Please complete your Applicant Portal setup using this email address to track your application progress.`;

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

    // 2. Application Submitted OR Portal & Live Check Completed
    const isPortalCreated = eventType === 'portal_created';

    if (targetEmail) {
      const applicantSubject = isPortalCreated
        ? 'Elderlycare UK — Live Check & Portal Setup Completed'
        : 'Elderlycare UK — Application Received Confirmation';

      const applicantRes = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: fromAddress,
          to: [targetEmail],
          subject: applicantSubject,
          html: buildStyledEmailHtml({
            eventType,
            fullName,
            email: targetEmail,
            role,
            applicationId,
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

    // Admin notification strictly for application_submitted or portal_created
    if (eventType === 'application_submitted' || eventType === 'portal_created') {
      const adminSubject = isPortalCreated
        ? `Portal & Live Check Completed: ${fullName || targetEmail || 'Applicant'}`
        : `New Job Application: ${fullName || targetEmail || 'Applicant'}`;

      const adminRes = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: fromAddress,
          to: [adminEmail],
          subject: adminSubject,
          html: buildStyledEmailHtml({
            eventType,
            fullName,
            email: targetEmail,
            role,
            applicationId,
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
