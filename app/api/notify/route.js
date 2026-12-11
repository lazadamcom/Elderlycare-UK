import { NextResponse } from "next/server";
import { Resend } from "resend";

const resend = new Resend(process.env.RESEND_API_KEY);

export async function POST(request) {
  try {
    const body = await request.json();
    const { type, applicantName, applicantEmail, jobTitle, location, refId } = body;

    if (!process.env.RESEND_API_KEY) {
      return NextResponse.json({ skipped: true });
    }

    if (type === "NEW_APPLICATION") {
      // 1. Send automated confirmation to applicant
      await resend.emails.send({
        from: "Elderlycare UK Recruitment <onboarding@resend.dev>",
        to: applicantEmail,
        subject: `Application Received: ${jobTitle} (${refId})`,
        html: `
          <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 8px; overflow: hidden;">
            <div style="background: #002664; color: #ffffff; padding: 24px;">
              <h2 style="margin: 0;">Elderlycare UK</h2>
              <p style="margin: 4px 0 0; font-size: 13px; color: #bfdbfe;">UK Health & Care Recruitment • CoS Sponsorship Division</p>
            </div>
            <div style="padding: 24px; color: #1e293b;">
              <p>Dear <strong>${applicantName}</strong>,</p>
              <p>Thank you for submitting your application for <strong>${jobTitle}</strong> in <strong>${location}</strong>.</p>
              <div style="background: #f4f7fa; padding: 14px; border-left: 4px solid #005EB8; margin: 16px 0;">
                <p style="margin: 0; font-size: 14px;"><strong>Application Reference:</strong> ${refId}</p>
                <p style="margin: 4px 0 0; font-size: 14px;"><strong>Current Status:</strong> Automated Document Screening</p>
                <p style="margin: 4px 0 0; font-size: 14px;"><strong>Visa Route:</strong> Certificate of Sponsorship (CoS) Eligible</p>
              </div>
              <p>You can log in to your <strong>Applicant Portal</strong> at any time using your email address to track document verification, interview scheduling, and CoS updates.</p>
              <p style="margin-top: 24px; font-size: 13px; color: #64748b;">Kind regards,<br/><strong>Candidate Placement Team</strong><br/>Elderlycare UK • London, United Kingdom</p>
            </div>
          </div>
        `,
      });

      // 2. Notify Admin
      if (process.env.ADMIN_EMAIL) {
        await resend.emails.send({
          from: "Elderlycare UK System <onboarding@resend.dev>",
          to: process.env.ADMIN_EMAIL,
          subject: `[New Application] ${applicantName} - ${jobTitle} (${refId})`,
          html: `<p><strong>${applicantName}</strong> (${applicantEmail}) applied for <strong>${jobTitle}</strong> (${location}).<br/>Ref ID: <strong>${refId}</strong>. Review documents in your Admin Dashboard.</p>`,
        });
      }
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
