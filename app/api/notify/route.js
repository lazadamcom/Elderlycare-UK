import { NextResponse } from 'next/server';

function buildStyledEmailHtml({ eventType, fullName, email, role, applicationId, isAdmin }) {
  const safeName = fullName || 'Applicant';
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
      ? `${safeName} (${email || 'N/A'}) has created their Applicant Portal account and completed their initial portal entry.`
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
    const { eventType, email, fullName, applicationId, role } = body || {};

    const apiKey = process.env.RESEND_API_KEY;
    const adminEmail = process.env.ADMIN_EMAIL || 'breakfilipino@gmail.com';
    const fromAddress =
      process.env.RESEND_FROM_EMAIL || 'Elderlycare UK <onboarding@resend.dev>';

    if (!apiKey) {
      return NextResponse.json(
        { ok: false, error: 'RESEND_API_KEY is missing in environment variables.' },
        { status: 500 }
      );
    }

    const isPortalCreated = eventType === 'portal_created';
    const results = {};

    if (email) {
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
          to: [email.trim().toLowerCase()],
          subject: applicantSubject,
          html: buildStyledEmailHtml({
            eventType,
            fullName,
            email,
            role,
            applicationId,
            isAdmin: false,
          }),
        }),
      });
      results.applicant = await applicantRes.json();
    }

    const adminSubject = isPortalCreated
      ? `Portal & Live Check Completed: ${fullName || email || 'Applicant'}`
      : `New Job Application: ${fullName || email || 'Applicant'}`;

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
          email,
          role,
          applicationId,
          isAdmin: true,
        }),
      }),
    });
    results.admin = await adminRes.json();

    return NextResponse.json({ ok: true, results });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err?.message || 'Notification route error.' },
      { status: 500 }
    );
  }
}
