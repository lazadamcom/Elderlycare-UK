import { NextResponse } from 'next/server';

export async function POST(req) {
  try {
    const body = await req.json();
    const { eventType, email, fullName, applicationId, role } = body || {};

    const apiKey = process.env.RESEND_API_KEY;
    const adminEmail = process.env.ADMIN_EMAIL || 'breakfilipino@gmail.com';
    const fromAddress = process.env.RESEND_FROM_EMAIL || 'Elderlycare UK <onboarding@resend.dev>';

    if (!apiKey) {
      return NextResponse.json(
        { ok: false, error: 'RESEND_API_KEY is not configured in environment variables.' },
        { status: 500 }
      );
    }

    const subjectMap = {
      application_submitted: `New Job Application: ${fullName || 'Applicant'}`,
      portal_created: `New Applicant Portal Account: ${fullName || email || 'Applicant'}`,
    };

    const subject =
      subjectMap[eventType] || `Elderlycare UK Recruitment Alert: ${eventType || 'Update'}`;

    const html = `
      <div style="font-family: Arial, sans-serif; line-height: 1.5; color: #0f172a;">
        <h2 style="margin: 0 0 12px;">Elderlycare UK Recruitment Notification</h2>
        <p><strong>Event:</strong> ${eventType || 'portal_activity'}</p>
        <p><strong>Applicant Name:</strong> ${fullName || 'N/A'}</p>
        <p><strong>Applicant Email:</strong> ${email || 'N/A'}</p>
        ${role ? `<p><strong>Applied Role:</strong> ${role}</p>` : ''}
        ${applicationId ? `<p><strong>Application ID:</strong> ${applicationId}</p>` : ''}
      </div>
    `;

    const resendRes = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: fromAddress,
        to: [adminEmail],
        subject,
        html,
      }),
    });

    const data = await resendRes.json();

    if (!resendRes.ok) {
      return NextResponse.json(
        { ok: false, error: data?.message || 'Resend rejected the email request.', details: data },
        { status: resendRes.status }
      );
    }

    return NextResponse.json({ ok: true, id: data?.id || null });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err?.message || 'Failed to send notification email.' },
      { status: 500 }
    );
  }
}
