import { NextRequest, NextResponse } from "next/server";
import nodemailer from "nodemailer";
import { z } from "zod";
import { getSettings, DEFAULT_SETTINGS } from "@/lib/settings";
import { clientIp, rateLimit } from "@/lib/rateLimit";
import { escapeHtml } from "@/lib/email";

// 5 submissions per IP per 10 minutes
const RATE_LIMIT = 5;
const WINDOW_SECONDS = 10 * 60;

// Single-line fields lose line breaks, which would otherwise reach mail headers.
const line = (max: number) =>
  z
    .string()
    .max(max)
    .transform((v) => v.replace(/[\r\n\t]+/g, " ").trim());

const contactSchema = z.object({
  name: line(100).pipe(z.string().min(1)),
  phone: line(40).pipe(z.string().min(1)),
  // Email and message are optional: a name and number is enough to call back.
  email: line(254)
    .pipe(z.union([z.literal(""), z.email()]))
    .optional()
    .default(""),
  message: z.string().max(5000).transform((v) => v.trim()).optional().default(""),
});

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as Record<string, unknown>;
    const ip = clientIp(req);

    // Honeypot: bots fill the hidden field, humans leave it empty. Browser autofill
    // can fill it too, so flag the message instead of dropping a real lead.
    // ("website" is the old field name, still sent by cached pages.)
    const isSuspectedSpam = Boolean(body?.hp_extra_field || body?.website);
    if (isSuspectedSpam) console.warn("[contact] honeypot filled", { ip });

    if (!rateLimit(`contact:${ip}`, RATE_LIMIT, WINDOW_SECONDS)) {
      return NextResponse.json(
        { error: "Too many requests. Please wait a few minutes and try again." },
        { status: 429 }
      );
    }

    const parsed = contactSchema.safeParse(body);
    if (!parsed.success) {
      const field = parsed.error.issues[0]?.path[0];
      const error =
        field === "email"
          ? "Please check your email address, or leave it empty."
          : field === "message"
          ? "Your message is too long. Please shorten it."
          : "Please enter your name and phone number.";
      return NextResponse.json({ error }, { status: 400 });
    }
    const { name, phone, email, message } = parsed.data;

    const raw = await getSettings();
    const s = { ...DEFAULT_SETTINGS, ...raw };

    const host = s.smtpHost;
    const port = parseInt(s.smtpPort || "587", 10);
    const user = s.smtpUser;
    const pass = s.smtpPass;
    const from = s.smtpFrom || user;
    const to = s.formEmail || s.email;

    if (!host || !user || !pass || !to) {
      console.error("[contact] SMTP is not configured (Dashboard → Settings)");
      return NextResponse.json(
        { error: "We couldn't send your message. Please call or WhatsApp us instead." },
        { status: 500 }
      );
    }

    const transporter = nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      auth: { user, pass },
    });

    await transporter.sendMail({
      from,
      to,
      ...(email && { replyTo: { name, address: email } }),
      subject: `${isSuspectedSpam ? "[Possible spam] " : ""}New Contact Form Message from ${name}`,
      html: `
        <div style="font-family:sans-serif;max-width:600px;margin:0 auto;">
          <h2 style="color:#c9a84c;">New Contact Form Submission</h2>
          <table style="width:100%;border-collapse:collapse;">
            <tr><td style="padding:8px;font-weight:bold;width:120px;">Name</td><td style="padding:8px;">${escapeHtml(name)}</td></tr>
            <tr style="background:#f9f9f9;"><td style="padding:8px;font-weight:bold;">Phone</td><td style="padding:8px;">${escapeHtml(phone)}</td></tr>
            <tr><td style="padding:8px;font-weight:bold;">Email</td><td style="padding:8px;">${escapeHtml(email) || "Not given"}</td></tr>
            <tr style="background:#f9f9f9;"><td style="padding:8px;font-weight:bold;vertical-align:top;">Message</td><td style="padding:8px;white-space:pre-wrap;">${escapeHtml(message) || "Not given"}</td></tr>
          </table>
        </div>
      `,
    });

    console.log("[contact] sent");

    // Auto-reply to the visitor (skipped for suspected bots). The clinic already has
    // the message, so a failure here must not tell the visitor it wasn't sent.
    if (!isSuspectedSpam && email) await transporter.sendMail({
      from,
      to: { name, address: email },
      subject: `Thank you for contacting Dr. Firas Zoghieb`,
      html: `
        <div style="font-family:sans-serif;max-width:600px;margin:0 auto;background:#0d0d0d;padding:40px 32px;border-radius:16px;">
          <div style="text-align:center;margin-bottom:32px;">
            <p style="color:#c9a84c;font-size:11px;letter-spacing:0.2em;text-transform:uppercase;margin:0 0 8px;">Dr. Firas Zoghieb</p>
            <h1 style="color:#ffffff;font-size:24px;margin:0;font-weight:700;">Thank You!</h1>
          </div>

          <div style="background:#161616;border:1px solid rgba(255,255,255,0.06);border-radius:12px;padding:24px;margin-bottom:24px;">
            <p style="color:rgba(255,255,255,0.7);font-size:15px;line-height:1.7;margin:0 0 12px;">
              Thank you for reaching out to Dr. Firas Zoghieb's clinic. We have received your message and our team will be in touch with you as soon as possible.
            </p>
            <p style="color:rgba(255,255,255,0.7);font-size:15px;line-height:1.7;margin:0;">
              We typically respond within <strong style="color:#c9a84c;">24 hours</strong>. If your enquiry is urgent, feel free to contact us directly on WhatsApp.
            </p>
          </div>

          <div style="text-align:center;margin-bottom:32px;">
            <a href="https://wa.me/971508696919" style="display:inline-block;background:#25d366;color:#ffffff;text-decoration:none;font-size:14px;font-weight:600;padding:12px 28px;border-radius:100px;">
              💬 Chat on WhatsApp
            </a>
          </div>

          <hr style="border:none;border-top:1px solid rgba(255,255,255,0.06);margin:0 0 24px;" />

          <p style="color:rgba(255,255,255,0.3);font-size:12px;text-align:center;margin:0;">
            Dr. Firas Zoghieb · Cosmetic Dentist Dubai<br/>
            Happiness St, Al Wasl, Dubai
          </p>
        </div>
      `,
    }).catch((err: unknown) => console.error("[contact] auto-reply failed", err));

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("[contact]", err);
    return NextResponse.json({ error: "Failed to send message. Please try again." }, { status: 500 });
  }
}
