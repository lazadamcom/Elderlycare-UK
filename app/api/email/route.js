import { NextResponse } from 'next/server';

export async function POST(req) {
  try {
    const body = await req.json();
    const adminEmail = process.env.ADMIN_NOTIFY_EMAIL || '';
    const recipient = body?.to || adminEmail;

    if (!recipient) {
      return NextResponse.json({ ok: false, error: 'Missing recipient email' }, { status: 400 });
    }

    const apiKey = process.env.RESEND_API_KEY || '';
    const fromAddr = process.env.FROM_EMAIL || 'Elderlycare UK <onboarding@resend.dev>';

    if (!apiKey) {
      return NextResponse.json(
        { ok: false, error: 'Missing RESEND_API_KEY environment variable' },
        { status: 500 }
      );
    }

    const resendRes = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: fromAddr,
        to: [recipient],
        subject: body.subject || 'Elderlycare UK Notification',
        text: body.text || '',
      }),
    });

    const data = await resendRes.json().catch(() => ({}));
    if (!resendRes.ok) {
      return NextResponse.json({ ok: false, error: data }, { status: resendRes.status });
    }

    return NextResponse.json({ ok: true, id: data.id || null });
  } catch (err) {
    return NextResponse.json({ ok: false, error: err?.message || 'Email error' }, { status: 500 });
  }
}
