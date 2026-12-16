import { Resend } from "resend";
import { ENV } from "./env";

// Lazy initialize Resend to avoid crashes when API key is missing
let resend: Resend | null = null;

function getResend(): Resend {
  if (!resend) {
    if (!ENV.resendApiKey) {
      console.warn(
        "[Email] Resend API key not configured. Emails will be logged but not sent."
      );
      resend = new Resend("test-key"); // Use dummy key for non-production
    } else {
      resend = new Resend(ENV.resendApiKey);
    }
  }
  return resend;
}

function getFrom(): string {
  return ENV.emailFrom || "noreply@babysitterconnect.tech";
}

export async function sendNewsletterEmail(
  recipients: string[],
  subject: string,
  html: string
) {
  if (recipients.length === 0) return;
  const from = "noreply@babysitterconnect.tech";
  const chunkSize = 50;
  for (let i = 0; i < recipients.length; i += chunkSize) {
    const chunk = recipients.slice(i, i + chunkSize);
    try {
      const resend = getResend();
      await Promise.all(
        chunk.map(email =>
          resend.emails.send({ from, to: email, subject, html })
        )
      );
    } catch (error) {
      console.error(
        `[Email] Failed to send newsletter batch (${i}-${i + chunk.length}):`,
        error
      );
    }
  }
}

interface BookingConfirmationEmailProps {
  parentEmail: string;
  parentName: string;
  babysitterName: string;
  sessionDate: string;
  startTime: string;
  endTime: string;
  totalAmount: number;
  bookingId: number;
}

interface SessionReminderEmailProps {
  email: string;
  name: string;
  babysitterName: string;
  sessionDate: string;
  startTime: string;
}

interface ReviewPromptEmailProps {
  email: string;
  name: string;
  otherPersonName: string;
  bookingId: number;
}

export async function sendBookingConfirmationEmail(
  props: BookingConfirmationEmailProps
) {
  try {
    const result = await getResend().emails.send({
      from: getFrom(),
      to: props.parentEmail,
      subject: `Booking Confirmed: ${props.babysitterName} on ${props.sessionDate}`,
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <h2>Booking Confirmed!</h2>
          <p>Hi ${props.parentName},</p>
          <p>Your booking with <strong>${props.babysitterName}</strong> has been confirmed.</p>
          <div style="background-color: #f5f5f5; padding: 20px; border-radius: 8px; margin: 20px 0;">
            <p><strong>Session Details:</strong></p>
            <p>Date: ${props.sessionDate}</p>
            <p>Time: ${props.startTime} - ${props.endTime}</p>
            <p>Total Amount: $${props.totalAmount.toFixed(2)}</p>
            <p>Booking ID: #${props.bookingId}</p>
          </div>
          <p>You can view and manage your booking in your dashboard.</p>
          <p>Best regards,<br/>BabySitter Connect</p>
        </div>
      `,
    });
    return result;
  } catch (error) {
    console.error("[Email] Failed to send booking confirmation:", error);
    throw error;
  }
}

export async function sendSessionReminderEmail(
  props: SessionReminderEmailProps
) {
  try {
    const result = await getResend().emails.send({
      from: getFrom(),
      to: props.email,
      subject: `Reminder: Your session with ${props.babysitterName} is in 1 hour`,
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <h2>Session Reminder</h2>
          <p>Hi ${props.name},</p>
          <p>Your babysitting session with <strong>${props.babysitterName}</strong> is starting in 1 hour!</p>
          <div style="background-color: #f5f5f5; padding: 20px; border-radius: 8px; margin: 20px 0;">
            <p><strong>Session Details:</strong></p>
            <p>Date: ${props.sessionDate}</p>
            <p>Time: ${props.startTime}</p>
          </div>
          <p>Make sure you're ready for the session.</p>
          <p>Best regards,<br/>BabySitter Connect</p>
        </div>
      `,
    });
    return result;
  } catch (error) {
    console.error("[Email] Failed to send session reminder:", error);
    throw error;
  }
}

export async function sendReviewPromptEmail(props: ReviewPromptEmailProps) {
  try {
    const result = await getResend().emails.send({
      from: getFrom(),
      to: props.email,
      subject: `Share your experience with ${props.otherPersonName}`,
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <h2>How was your session?</h2>
          <p>Hi ${props.name},</p>
          <p>We'd love to hear about your recent session with <strong>${props.otherPersonName}</strong>!</p>
          <p>Your feedback helps us maintain a safe and trusted community.</p>
          <div style="margin: 20px 0;">
            <a href="${process.env.FRONTEND_URL}/bookings/${props.bookingId}" style="background-color: #0066cc; color: white; padding: 12px 24px; border-radius: 6px; text-decoration: none; display: inline-block;">
              Leave a Review
            </a>
          </div>
          <p>Best regards,<br/>BabySitter Connect</p>
        </div>
      `,
    });
    return result;
  } catch (error) {
    console.error("[Email] Failed to send review prompt:", error);
    throw error;
  }
}

export async function sendVerificationApprovedEmail(
  email: string,
  name: string
) {
  try {
    const result = await getResend().emails.send({
      from: getFrom(),
      to: email,
      subject: "Your identity has been verified!",
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin:0 auto;">
          <h2>Identity Verified!</h2>
          <p>Hi ${name},</p>
          <p>Great news! Your identity has been verified successfully.</p>
          <p>You can now receive bookings and start earning.</p>
          <div style="margin: 20px 0;">
            <a href="${process.env.FRONTEND_URL}/babysitter-dashboard" style="background-color: #0066cc; color: white; padding: 12px 24px; border-radius: 6px; text-decoration: none; display: inline-block;">
              Go to Dashboard
            </a>
          </div>
          <p>If you have any questions, feel free to reach out to our support team.</p>
          <p>Best regards,<br/>BabySitter Connect</p>
        </div>
      `,
    });
    return result;
  } catch (error) {
    console.error("[Email] Failed to send verification approved email:", error);
    throw error;
  }
}

export async function sendVerificationRejectedEmail(
  email: string,
  name: string,
  reason?: string
) {
  try {
    const result = await getResend().emails.send({
      from: getFrom(),
      to: email,
      subject: "Verification not approved",
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin:0 auto;">
          <h2>Verification Update</h2>
          <p>Hi ${name},</p>
          <p>Your identity verification was not approved.</p>
          ${
            reason
              ? `<div style="background-color: #fef2f2; padding: 15px; border-radius: 6px; border-left: 4px solid #dc2626; margin: 20px 0;">
            <p style="margin: 0; color: #991b1b;"><strong>Reason:</strong> ${reason}</p>
          </div>`
              : ""
          }
          <p>Please re-submit your verification with clearer documents. Make sure your ID and face are clearly visible.</p>
          <div style="margin: 20px 0;">
            <a href="${process.env.FRONTEND_URL}/babysitter-dashboard/verification" style="background-color: #0066cc; color: white; padding: 12px 24px; border-radius: 6px; text-decoration: none; display: inline-block;">
              Re-submit Verification
            </a>
          </div>
          <p>If you need help, please contact our support team.</p>
          <p>Best regards,<br/>BabySitter Connect</p>
        </div>
      `,
    });
    return result;
  } catch (error) {
    console.error("[Email] Failed to send verification rejected email:", error);
    throw error;
  }
}

export async function sendEmailVerificationEmail(
  email: string,
  verificationLink: string
) {
  try {
    const result = await getResend().emails.send({
      from: getFrom(),
      to: email,
      subject: "Verify your BabySitter Connect email",
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin:0 auto;">
          <h2>Verify Your Email</h2>
          <p>Thank you for signing up for BabySitter Connect!</p>
          <p>Click the link below to verify your email address:</p>
          <div style="margin: 20px 0;">
            <a href="${verificationLink}" style="background-color: #0066cc; color: white; padding: 12px 24px; border-radius: 6px; text-decoration: none; display: inline-block;">
              Verify Email
            </a>
          </div>
          <p>If you didn't create this account, you can ignore this email.</p>
          <p>Best regards,<br/>BabySitter Connect</p>
        </div>
      `,
    });
    if ((result as any)?.error) {
      throw new Error((result as any).error.message || "Resend send failed");
    }
    console.log("[Email] Verification email sent successfully:", result);
    return result;
  } catch (error) {
    console.error("[Email] Failed to send verification email:", error);
    throw error;
  }
}

export async function sendPasswordResetEmail(email: string, resetLink: string) {
  try {
    const result = await getResend().emails.send({
      from: getFrom(),
      to: email,
      subject: "Reset your BabySitter Connect password",
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <h2>Reset Your Password</h2>
          <p>We received a request to reset your password.</p>
          <p>Click the link below to create a new password:</p>
          <div style="margin: 20px 0;">
            <a href="${resetLink}" style="background-color: #0066cc; color: white; padding: 12px 24px; border-radius: 6px; text-decoration: none; display: inline-block;">
              Reset Password
            </a>
          </div>
          <p>This link expires in 24 hours.</p>
          <p>If you didn't request this, you can ignore this email.</p>
          <p>Best regards,<br/>BabySitter Connect</p>
        </div>
      `,
    });
    return result;
  } catch (error) {
    console.error("[Email] Failed to send password reset email:", error);
    throw error;
  }
}

export async function sendAdminAlertEmail(subject: string, message: string) {
  try {
    const result = await getResend().emails.send({
      from: getFrom(),
      to: process.env.ADMIN_EMAIL || "",
      subject: `[Admin Alert] ${subject}`,
      html: `
        <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #e0e0e0; padding: 20px; border-radius: 8px;">
          <h2 style="color: #0f172a; margin-top: 0;">Platform Notification</h2>
          <div style="background-color: #f8fafc; padding: 15px; border-radius: 6px; border-left: 4px solid #0066cc;">
            <p style="margin: 0; color: #334155; font-size: 16px;">${message}</p>
          </div>
          <p style="font-size: 12px; color: #94a3b8; margin-top: 20px;">
            This is an automated system alert for BabySitter Connect administrators.
          </p>
        </div>
      `,
    });
    return result;
  } catch (error) {
    console.error("[Email] Failed to send admin alert:", error);
    throw error;
  }
}

export async function sendTicketResolvedEmail(
  to: string,
  name: string,
  ticketSubject: string,
  adminResponse: string
) {
  try {
    const result = await getResend().emails.send({
      from: getFrom(),
      to,
      subject: `Your support ticket has been resolved: ${ticketSubject}`,
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <h2>Support Ticket Resolved</h2>
          <p>Hi ${name},</p>
          <p>Your support ticket <strong>"${ticketSubject}"</strong> has been resolved by our team.</p>
          <div style="background-color: #f5f5f5; padding: 20px; border-radius: 8px; margin: 20px 0;">
            <p><strong>Admin Response:</strong></p>
            <p>${adminResponse}</p>
          </div>
          <p>If you have any further questions, feel free to create a new support ticket.</p>
          <p>Best regards,<br/>BabySitter Connect Support Team</p>
        </div>
      `,
    });
    return result;
  } catch (error) {
    console.error("[Email] Failed to send ticket resolved email:", error);
    throw error;
  }
}

export async function sendEmailVerificationReminderEmail(
  email: string,
  name: string,
  verificationLink: string
) {
  try {
    await getResend().emails.send({
      from: getFrom(),
      to: email,
      subject: "Don't forget to verify your email address",
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <h2>Verify Your Email</h2>
          <p>Hi ${name},</p>
          <p>You signed up for BabySitter Connect but haven't verified your email yet.</p>
          <p>Verifying your email lets you complete your profile and start finding babysitters or getting booked.</p>
          <div style="margin: 20px 0;">
            <a href="${verificationLink}" style="background-color: #0066cc; color: white; padding: 12px 24px; border-radius: 6px; text-decoration: none; display: inline-block;">
              Verify Email Now
            </a>
          </div>
          <p>If you didn't create this account, you can ignore this email.</p>
          <p>Best regards,<br/>BabySitter Connect</p>
        </div>
      `,
    });
  } catch (error) {
    console.error("[Email] Failed to send email verification reminder:", error);
  }
}

export async function sendOnboardingReminderEmail(
  email: string,
  name: string,
  onboardingLink: string
) {
  try {
    await getResend().emails.send({
      from: getFrom(),
      to: email,
      subject: "Complete your babysitter profile to start getting booked",
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <h2>Finish Your Profile</h2>
          <p>Hi ${name},</p>
          <p>You registered as a babysitter but haven't completed your profile setup yet.</p>
          <p>Families are searching for babysitters right now â€” finish your profile so they can find and book you!</p>
          <div style="margin: 20px 0;">
            <a href="${onboardingLink}" style="background-color: #0066cc; color: white; padding: 12px 24px; border-radius: 6px; text-decoration: none; display: inline-block;">
              Complete Profile
            </a>
          </div>
          <p>It only takes a few minutes to add your details, rates, and availability.</p>
          <p>Best regards,<br/>BabySitter Connect</p>
        </div>
      `,
    });
  } catch (error) {
    console.error("[Email] Failed to send onboarding reminder:", error);
  }
}

export async function sendProfileCompletionReminderEmail(
  email: string,
  name: string,
  missingFields: string[],
  editLink: string
) {
  try {
    await getResend().emails.send({
      from: getFrom(),
      to: email,
      subject: "Your babysitter profile needs a few more details",
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <h2>Profile Needs Attention</h2>
          <p>Hi ${name},</p>
          <p>Your babysitter profile is missing some important information that parents look for when choosing a sitter.</p>
          <div style="background-color: #fef2f2; padding: 15px; border-radius: 6px; border-left: 4px solid #dc2626; margin: 20px 0;">
            <p style="margin: 0; color: #991b1b;"><strong>Missing details:</strong></p>
            <ul style="margin: 8px 0 0 0; color: #991b1b;">
              ${missingFields.map(f => `<li>${f}</li>`).join("")}
            </ul>
          </div>
          <p>Complete your profile to appear in search results and start receiving booking requests.</p>
          <div style="margin: 20px 0;">
            <a href="${editLink}" style="background-color: #0066cc; color: white; padding: 12px 24px; border-radius: 6px; text-decoration: none; display: inline-block;">
              Complete My Profile
            </a>
          </div>
          <p>Best regards,<br/>BabySitter Connect</p>
        </div>
      `,
    });
  } catch (error) {
    console.error("[Email] Failed to send profile completion reminder:", error);
  }
}
