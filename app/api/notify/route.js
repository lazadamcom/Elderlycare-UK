import { NextResponse } from 'next/server';

function buildApplicantEmailHtml({ eventType, fullName, email, role, applicationId }) {
  const safeName = fullName || 'Applicant';
  const isPortalCreated = eventType === 'portal_created';

  const heading = isPortalCreated
    ? 'Live Check & Portal Setup Complete'
    : 'Job Application Received';

  const leadMessage = isPortalCreated
    ? `Dear ${safeName}, your live check verification and Applicant Portal account setup with Elderlycare UK have been completed. You can now sign in to your portal to view your application stage, review updates, and Certificate of Sponsorship (CoS) details.`
    : `Dear ${safeName}, thank you for submitting your job application to Elderlycare UK. Your application has been received by our recruitment team and you can now complete your Applicant Portal setup using this email address.`;

  return `
    <div style="background:#f8fafc;padding:24px;font-family:Arial,Helvetica,sans-serif;color:#0f172a;">
      <div style="max-width:580px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;">
        <div style="background:#172554;color:#ffffff;padding:20px 24px;">
          <div style="font-size:12px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#93c5fd;">
            Elderlycare UK · Recruitment Desk
          </div>
          <h1 style="margin:6px 0 0;font-size:20px;font-weight:700;">${heading}</h1>
        </div>
        <div style="padding:24px;font-size:14px;line-height:1.6;color:#334155;">
          <p style="margin:0 0 14px;">${leadMessage}</p>
          <div style="background:#f1f5f9;border-radius:8px;padding:14px 16px;margin:16px 0;font-size:13px;color:#0f172a;">
            <p style="margin:4px 0;"><strong>Applicant:</strong> ${safeName}</p>
            <p style="margin:4px 0;"><strong>Registered Email:</strong> ${email || 'N/A'}</p>
            ${role ? `<p style="margin:4px 0;"><strong>Role Applied:</strong> ${role}</p>` : ''}
            ${applicationId ? `<p style="margin:4px 0;"><strong>Reference ID:</strong> ${applicationId}</p>` : ''}
          </div>
          <p style="margin:14px 0 0;font-size:12px;color:#64748b;">
            If you need assistance, please contact Elderlycare UK 24/7 Live Support through the portal.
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
        { ok: false, error: 'RESEND_API_KEY is not configured.' },
        { status: 500 }
      );
    }

    const isPortalCreated = eventType === 'portal_created';
    const applicantSubject = isPortalCreated
      ? 'Elderlycare UK — Live Check & Portal Setup Completed'
      : 'Elderlycare UK — Application Confirmation';

    const results = {};

    if (email) {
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
          html: buildApplicantEmailHtml({ eventType, fullName, email, role, applicationId }),
        }),
      });
      results.applicant = await applicantRes.json();
      if (!applicantRes.ok) {
        return NextResponse.json(
          {
            ok: false,
            error: results.applicant?.message || 'Failed sending applicant email.',
            details: results,
          },
          { status: applicantRes.status }
        );
      }
    }

    const adminSubject = isPortalCreated
      ? `Portal Activated: ${fullName || email || 'Applicant'}`
      : `New Application: ${fullName || email || 'Applicant'}`;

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
        html: buildApplicantEmailHtml({ eventType, fullName, email, role, applicationId }),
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
