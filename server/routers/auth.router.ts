import { TRPCError } from "@trpc/server";
import { z } from "zod";
import bcrypt from "bcryptjs";
import {
  protectedProcedure,
  publicProcedure,
  router,
} from "../_core/trpc";
import { getSessionCookieOptions } from "../_core/cookies";
import { COOKIE_NAME } from "../../shared/const";
import { storagePut, storageDelete } from "../storage";
import {
  getUserById,
  getUserByEmail,
  updateUser,
  clearSitterActivity,
  getDb,
} from "../db";
import { generateSecureToken } from "./_shared";
import { ENV } from "../_core/env";
import { verifyCaptcha } from "../_core/verifyCaptcha";
import { and, eq, gte } from "drizzle-orm";
import { sql } from "drizzle-orm";
import { users } from "../../drizzle/schema";

export const authRouter = router({
  me: publicProcedure.query(async ({ ctx }) => {
    if (!ctx.user) return null;
    const user = await getUserById(ctx.user.id);
    if (user?.profilePhotoUrl?.startsWith("http")) {
      const key = new URL(user.profilePhotoUrl).pathname.slice(1);
      user.profilePhotoUrl = `/api/s3/${key}`;
    }
    return user ?? null;
  }),
  logout: publicProcedure.mutation(async ({ ctx }) => {
    if (ctx.user && ctx.user.appRole === "babysitter") {
      await clearSitterActivity(ctx.user.id).catch(e =>
        console.error("[Logout] Failed to clear activity:", e)
      );
    }
    const cookieOptions = getSessionCookieOptions(ctx.req);
    ctx.res.clearCookie(COOKIE_NAME, cookieOptions);
    return { success: true } as const;
  }),
  updateProfile: protectedProcedure
    .input(
      z.object({
        name: z.string().min(1).optional(),
        phone: z.string().optional(),
        address: z.string().optional(),
        city: z.string().optional(),
        zipCode: z.string().optional(),
        numberOfChildren: z.number().optional(),
        childrenAges: z.string().optional(),
        locationLat: z.number().optional(),
        locationLng: z.number().optional(),
        onboardingCompleted: z.boolean().optional(),
        appRole: z.enum(["parent", "babysitter"]).optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const updateData: any = { ...input };
      if (updateData.locationLat !== undefined)
        updateData.locationLat = String(updateData.locationLat);
      if (updateData.locationLng !== undefined)
        updateData.locationLng = String(updateData.locationLng);
      await updateUser(ctx.user.id, updateData);
      return { success: true };
    }),
  uploadPhoto: protectedProcedure
    .input(
      z.object({
        base64: z.string().max(14000000),
        mimeType: z.string().default("image/jpeg"),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const buffer = Buffer.from(input.base64, "base64");
      if (buffer.length > 10485760) {
        throw new TRPCError({
          code: "PAYLOAD_TOO_LARGE",
          message: "Image must be under 10MB",
        });
      }

      const user = await getUserById(ctx.user.id);
      if (user?.profilePhotoKey) {
        await storageDelete(user.profilePhotoKey);
      }

      const key = `users/${ctx.user.id}/photo_${Date.now()}.jpg`;
      const { url, key: storedKey } = await storagePut(key, buffer, input.mimeType);
      await updateUser(ctx.user.id, {
        profilePhotoUrl: url,
        profilePhotoKey: storedKey,
      });
      return { url };
    }),

  forgotPassword: publicProcedure
    .input(z.object({ email: z.string().email(), captchaToken: z.string().optional() }))
    .mutation(async ({ input }) => {
      if (input.captchaToken) {
        await verifyCaptcha(input.captchaToken).catch(() => {});
      }
      const user = await getUserByEmail(input.email);
      if (!user) return { success: true };

      const token = generateSecureToken();
      const expires = new Date(Date.now() + 24 * 60 * 60 * 1000);

      await updateUser(user.id, {
        resetToken: token,
        resetTokenExpires: expires
          .toISOString()
          .slice(0, 19)
          .replace("T", " "),
      });

      const { sendPasswordResetEmail } = await import("../_core/email");
      const resetLink = `${ENV.frontendUrl}/reset-password?token=${token}`;
      await sendPasswordResetEmail(input.email, resetLink);

      return { success: true };
    }),

  resetPassword: publicProcedure
    .input(z.object({ token: z.string(), password: z.string().min(8) }))
    .mutation(async ({ input, ctx }) => {
      const ip =
        ctx.req?.headers?.["x-forwarded-for"] ||
        ctx.req?.socket?.remoteAddress ||
        "unknown";
      const key = `reset:${ip}`;
      const now = Date.now();
      const windowMs = 60 * 60 * 1000;
      const maxAttempts = 5;
      if (!globalThis.__rateLimitStore)
        globalThis.__rateLimitStore = new Map();
      const attempts =
        (globalThis.__rateLimitStore as Map<string, number[]>).get(key) || [];
      const recent = attempts.filter(t => now - t < windowMs);
      if (recent.length >= maxAttempts) {
        throw new TRPCError({
          code: "TOO_MANY_REQUESTS",
          message: "Too many attempts. Try again later.",
        });
      }
      recent.push(now);
      (globalThis.__rateLimitStore as Map<string, number[]>).set(key, recent);
      const db = await getDb();
      if (!db)
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Database unavailable",
        });

      const result = await db
        .select()
        .from(users)
        .where(
          and(
            eq(users.resetToken, input.token),
            gte(
              users.resetTokenExpires,
              new Date().toISOString().slice(0, 19).replace("T", " ")
            )
          )
        )
        .limit(1);
      if (!result[0]) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Invalid or expired reset token.",
        });
      }

      const passwordHash = await bcrypt.hash(input.password, 12);

      await updateUser(result[0].id, {
        passwordHash,
        resetToken: null,
        resetTokenExpires: null,
      });

      return { success: true };
    }),

  confirmEmailUpdate: publicProcedure
    .input(z.object({ token: z.string() }))
    .mutation(async ({ input }) => {
      const db = await getDb();
      if (!db)
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Database unavailable",
        });

      const result = await db
        .select()
        .from(users)
        .where(
          and(
            eq(users.verificationToken, input.token),
            gte(users.verificationTokenExpires, new Date().toISOString())
          )
        )
        .limit(1);

      const user = result[0];
      if (!user || !user.pendingEmail) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Invalid or expired token",
        });
      }

      await updateUser(user.id, {
        email: user.pendingEmail,
        pendingEmail: null,
        isEmailVerified: true,
        verificationToken: null,
        verificationTokenExpires: null,
      });

      return { success: true };
    }),

  verifyEmail: publicProcedure
    .input(z.object({ token: z.string() }))
    .mutation(async ({ input }) => {
      const db = await getDb();
      if (!db)
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Database unavailable",
        });

      const result = await db
        .select()
        .from(users)
        .where(
          and(
            eq(users.verificationToken, input.token),
            gte(users.verificationTokenExpires, new Date().toISOString())
          )
        )
        .limit(1);

      const user = result[0];
      if (!user) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Invalid or expired verification token",
        });
      }

      await updateUser(user.id, {
        isEmailVerified: true,
        verificationToken: null,
        verificationTokenExpires: null,
        pendingEmail: null,
      });

      return { success: true };
    }),

  resendVerification: publicProcedure
    .input(z.object({ email: z.string().email(), captchaToken: z.string().optional() }))
    .mutation(async ({ input }) => {
      if (input.captchaToken) {
        await verifyCaptcha(input.captchaToken).catch(() => {});
      }
      const user = await getUserByEmail(input.email);
      if (!user) return { success: true };

      const verificationToken = generateSecureToken();
      const verificationTokenExpires = new Date(
        Date.now() + 24 * 60 * 60 * 1000
      );

      await updateUser(user.id, {
        verificationToken,
        verificationTokenExpires: verificationTokenExpires
          .toISOString()
          .slice(0, 19)
          .replace("T", " "),
      });

      const { sendEmailVerificationEmail } = await import("../_core/email");
      const verificationLink = `${ENV.frontendUrl}/verify-email?token=${verificationToken}`;
      await sendEmailVerificationEmail(user.email, verificationLink);

      return { success: true };
    }),

    updateEmail: protectedProcedure
      .input(
        z.object({ newEmail: z.string().email(), password: z.string().min(1) })
      )
      .mutation(async ({ ctx, input }) => {
        if (!ctx.user.passwordHash) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Password login required to change email",
          });
        }

        const valid = await bcrypt.compare(
          input.password,
          ctx.user.passwordHash
        );
        if (!valid) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Invalid password",
          });
        }

        const verificationToken = generateSecureToken();
        const verificationTokenExpires = new Date(
          Date.now() + 24 * 60 * 60 * 1000
        );

        await updateUser(ctx.user.id, {
          pendingEmail: input.newEmail,
          verificationToken,
          verificationTokenExpires: verificationTokenExpires
            .toISOString()
            .slice(0, 19)
            .replace("T", " "),
        });

        const { sendEmailVerificationEmail } = await import("../_core/email");
        const verificationLink = `${ENV.frontendUrl}/verify-email?token=${verificationToken}&type=email_update`;
        await sendEmailVerificationEmail(input.newEmail, verificationLink);

        return { success: true };
      }),

    deleteAccount: protectedProcedure
      .input(
        z.object({
          password: z.string().optional(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        if (ctx.user.passwordHash) {
          if (!input.password) {
            throw new TRPCError({
              code: "BAD_REQUEST",
              message: "Password is required to delete your account",
            });
          }
          const valid = await bcrypt.compare(
            input.password,
            ctx.user.passwordHash
          );
          if (!valid) {
            throw new TRPCError({
              code: "BAD_REQUEST",
              message: "Invalid password",
            });
          }
        }

        const now = new Date()
          .toISOString()
          .slice(0, 19)
          .replace("T", " ");

        await updateUser(ctx.user.id, {
          name: null,
          email: null,
          phone: null,
          passwordHash: null,
          profilePhotoUrl: null,
          profilePhotoKey: null,
          isSuspended: true,
          deletedAt: now,
        });

        const cookieOptions = getSessionCookieOptions(ctx.req);
        ctx.res.clearCookie(COOKIE_NAME, cookieOptions);

        return { success: true };
      }),
});
