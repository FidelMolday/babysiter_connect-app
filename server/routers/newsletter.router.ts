import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { publicProcedure, adminProcedure, router } from "../_core/trpc";
import {
  subscribeToNewsletter,
  getNewsletterSubscribers,
} from "../db";
import { sendNewsletterEmail } from "../_core/email";
import { verifyCaptcha } from "../_core/verifyCaptcha";

export const newsletterRouter = router({
  subscribe: publicProcedure
    .input(z.object({ email: z.string().email(), captchaToken: z.string().optional() }))
    .mutation(async ({ input }) => {
      if (input.captchaToken) {
        await verifyCaptcha(input.captchaToken).catch(() => {});
      }
      try {
        return await subscribeToNewsletter(input.email);
      } catch (err) {
        console.error("Newsletter subscribe error:", err);
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Something went wrong. Please try again later.",
        });
      }
    }),
  list: adminProcedure.query(async () => {
    return getNewsletterSubscribers();
  }),
  send: adminProcedure
    .input(
      z.object({
        subject: z.string().min(1).max(200),
        html: z.string().min(1),
        previewText: z.string().max(300).optional(),
      })
    )
    .mutation(async ({ input }) => {
      const subscribers = await getNewsletterSubscribers();
      const active = subscribers.filter((s: any) => !s.unsubscribedAt);
      const emails = active.map((s: any) => s.email);
      if (emails.length === 0) return { sent: 0 };
      await sendNewsletterEmail(emails, input.subject, input.html);
      return { sent: emails.length };
    }),
});
