import { NextResponse } from 'next/server';
import { Resend } from 'resend';

const resend = process.env.RESEND_API_KEY ? new Resend(process.env.RESEND_API_KEY) : null;

export async function POST(req) {
  try {
    const body = await req.json();
    const toEmail = process.env.ADMIN_NOTIFICATION_EMAIL || 'breakfilipino@gmail.com';
    const fromEmail = process.env.RESEND_FROM_EMAIL || 'noreply@elderlycareuk.org';

    if (!resend) {
      return NextResponse.json({ ok: true, skipped: 'RESEND_API_KEY not configured' });
    }

    let subject = 'Elderlycare UK Notification';
    let html = '<p>New activity on Elderlycare UK.</p>';

    if (body.eventType === 'first_chat_message') {
      subject = `New Live Support Chat – ${body.visitorLabel || body.sessionId}`;
      html = `
        <h2>New Visitor Live Support Message</h2>
        <p><strong>Session:</strong> ${body.visitorLabel || body.sessionId}</p>
        <p><strong>Message:</strong> ${body.text || ''}</p>
        ${body.fileUrl ? `<p><strong>Attachment:</strong> <a href="${body.fileUrl}">${body.fileName || 'View File'}</a></p>` : ''}
      `;
    } else if (body.eventType === 'portal_created') {
      subject = `Applicant Portal Account Created – ${body.email}`;
      html = `
        <h2>Applicant Created Portal Account</h2>
        <p><strong>Email:</strong> ${body.email}</p>
        <p><strong>Applicant Name:</strong> ${body.fullName || 'Applicant'}</p>
      `;
    } else {
      subject = `New Job Application – ${body.fullName || 'Applicant'} (${body.role || 'Role'})`;
      html = `
        <h2>New Job Application Submitted</h2>
        <p><strong>Full Name:</strong> ${body.fullName || ''}</p>
        <p><strong>Email:</strong> ${body.email || ''}</p>
        <p><strong>Phone / WhatsApp:</strong> ${body.phone || ''}</p>
        <p><strong>Nationality:</strong> ${body.nationality || ''}</p>
        <p><strong>Position:</strong> ${body.role || ''}</p>
        <p><strong>CoS Requirement:</strong> ${body.requiresCoS || ''}</p>
      `;
    }

    await resend.emails.send({
      from: fromEmail,
      to: toEmail,
      subject,
      html,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err?.message || 'Failed to send notification email' },
      { status: 500 }
    );
  }
}
