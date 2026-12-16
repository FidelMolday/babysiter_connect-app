import { TRPCError } from "@trpc/server";
import { z } from "zod";
import bcrypt from "bcryptjs";
import {
  protectedProcedure,
  publicProcedure,
  router,
} from "../_core/trpc";
import { storagePut, storageDelete } from "../storage";
import { ENV } from "../_core/env";
import {
  searchBabysitters,
  updateSitterActivity,
  getUserById,
  getBabysitterProfile,
  getCertifications,
  getReviewsForBabysitter,
  getAvailabilitySlots,
  getBlockedDates,
  getCompletedBookingCount,
  isFavorite,
  getProfileCompleteness,
  upsertBabysitterProfile,
  updateUser,
  setAvailabilitySlots,
  addBlockedDate,
  removeBlockedDate,
  getBookingsForUser,
  addCertification,
  getAdminUsers,
  createNotification,
} from "../db";
import { handleEmailError } from "./_shared";

export const babysittersRouter = router({
  search: publicProcedure
    .input(
      z.object({
        city: z.string().optional(),
        lat: z.number().optional(),
        lng: z.number().optional(),
        radiusKm: z.number().optional(),
        minRate: z.number().optional(),
        maxRate: z.number().optional(),
        minRating: z.number().optional(),
        certifications: z.array(z.string()).optional(),
        languages: z.array(z.string()).optional(),
        specialNeeds: z.boolean().optional(),
        yearsExperience: z.number().optional(),
        ageGroups: z.array(z.string()).optional(),
        includeUnverified: z.boolean().optional(),
        includeIncomplete: z.boolean().optional(),
        country: z.string().optional(),
        limit: z.number().default(20),
        offset: z.number().default(0),
      })
    )
    .query(async ({ input, ctx }) => {
      const results = await searchBabysitters({
        ...input,
        currentUserId: ctx.user?.id,
      });
      for (const r of results) {
        const url = r.user.profilePhotoUrl;
        if (url && url.startsWith("http")) {
          try {
            const key = new URL(url).pathname.slice(1);
            r.user.profilePhotoUrl = `/api/s3/${key}`;
          } catch {
            // URL may already be proxied
          }
        }
      }
      return results;
    }),

  ping: protectedProcedure.mutation(async ({ ctx }) => {
    await updateSitterActivity(ctx.user.id);
    return { success: true };
  }),

  getById: publicProcedure
    .input(z.object({ userId: z.number() }))
    .query(async ({ input, ctx }) => {
      const user = await getUserById(input.userId);
      if (!user) throw new TRPCError({ code: "NOT_FOUND" });
      const profile = await getBabysitterProfile(input.userId);
      const certs = await getCertifications(input.userId);
      const reviewsData = await getReviewsForBabysitter(input.userId);
      const slots = await getAvailabilitySlots(input.userId);
      const blocked = await getBlockedDates(input.userId);
      const totalBookings = await getCompletedBookingCount(input.userId);
      let isFav = false;
      if (ctx.user) {
        isFav = await isFavorite(ctx.user.id, input.userId);
      }
      return {
        user,
        profile,
        certifications: certs,
        reviews: reviewsData,
        availabilitySlots: slots,
        blockedDates: blocked,
        totalBookings,
        isFavorite: isFav,
      };
    }),

  myProfile: protectedProcedure.query(async ({ ctx }) => {
    const profile = await getBabysitterProfile(ctx.user.id);
    const certs = await getCertifications(ctx.user.id);
    const slots = await getAvailabilitySlots(ctx.user.id);
    const blocked = await getBlockedDates(ctx.user.id);
    return {
      profile,
      certifications: certs,
      availabilitySlots: slots,
      blockedDates: blocked,
    };
  }),

  getProfileCompleteness: protectedProcedure.query(async ({ ctx }) => {
    const profile = await getBabysitterProfile(ctx.user.id);
    return getProfileCompleteness(profile);
  }),

  updateProfile: protectedProcedure
    .input(
      z.object({
        bio: z.string().max(2000).optional(),
        hourlyRate: z.string().optional(),
        dailyRate: z.string().optional(),
        monthlyRate: z.string().optional(),
        yearsExperience: z.number().optional(),
        city: z.string().optional(),
        zipCode: z.string().optional(),
        address: z.string().optional(),
        languages: z.string().optional(),
        certifications: z.string().optional(),
        specialNeedsExperience: z.boolean().optional(),
        servicesOffered: z.string().optional(),
        locationLat: z.number().optional(),
        locationLng: z.number().optional(),
        country: z.string().optional(),
        payoutMethod: z
          .enum(["stripe_connect", "manual", "mpesa", "bank_transfer"])
          .optional(),
        payoutDetails: z.string().nullable().optional(),
        dateOfBirth: z.string().optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      if (input.country !== undefined) {
        const existing = await getBabysitterProfile(ctx.user.id);
        if (existing?.country && existing.country !== input.country) {
          const { isAdmin } = await import("../_core/trpc");
          if (!isAdmin(ctx.user)) {
            throw new TRPCError({
              code: "FORBIDDEN",
              message: "Country cannot be changed after onboarding. Contact support to update your country.",
            });
          }
        }
      }

      // Rate cap validation for Kenyan babysitters (rates stored natively in KES)
      const isKenya =
        input.country === "Kenya" || input.country === "KE";
      if (isKenya) {
        if (input.dailyRate && Number(input.dailyRate) > 500) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Daily rate cannot exceed KES 500",
          });
        }
        if (input.monthlyRate && Number(input.monthlyRate) > 15000) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Monthly rate cannot exceed KES 15,000",
          });
        }
      }

      const updateData: any = { ...input };
      if (updateData.locationLat !== undefined)
        updateData.locationLat = String(updateData.locationLat);
      if (updateData.locationLng !== undefined)
        updateData.locationLng = String(updateData.locationLng);

      await upsertBabysitterProfile(ctx.user.id, updateData);

      const userUpdateData: any = {};
      if (input.locationLat !== undefined)
        userUpdateData.locationLat = String(input.locationLat);
      if (input.locationLng !== undefined)
        userUpdateData.locationLng = String(input.locationLng);
      if (input.city !== undefined) userUpdateData.city = input.city;
      if (input.zipCode !== undefined) userUpdateData.zipCode = input.zipCode;
      if (input.address !== undefined) userUpdateData.address = input.address;

      if (Object.keys(userUpdateData).length > 0) {
        await updateUser(ctx.user.id, userUpdateData);
      }

      return { success: true };
    }),

  resetMpesaVerification: protectedProcedure
    .input(z.object({ password: z.string().min(1) }))
    .mutation(async ({ ctx, input }) => {
      if (!ctx.user.passwordHash) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Password login required to change M-Pesa number",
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
      await upsertBabysitterProfile(ctx.user.id, {
        mpesaPhone: null,
        mpesaVerified: false,
        mpesaVerifiedAt: null,
        mpesaVerificationRef: null,
      });
      return { success: true };
    }),

  uploadDocument: protectedProcedure
    .input(
      z.object({
        base64: z.string().max(14000000),
        mimeType: z.string().default("image/jpeg"),
        docType: z.string().default("government_id"),
        fileName: z.string().default("document"),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const buffer = Buffer.from(input.base64, "base64");
      if (buffer.length > 10485760) {
        throw new TRPCError({
          code: "PAYLOAD_TOO_LARGE",
          message: "File must be under 10MB",
        });
      }
      const key = `babysitters/${ctx.user.id}/${input.docType}_${Date.now()}_${input.fileName}`;
      const { url } = await storagePut(key, buffer, input.mimeType);
      await upsertBabysitterProfile(ctx.user.id, {
        idDocumentUrl: url,
        idDocumentKey: key,
        verificationStatus: "pending",
      });
      return { success: true, url };
    }),

  uploadId: protectedProcedure
    .input(
      z.object({
        base64: z.string().max(14000000),
        mimeType: z.string().default("image/jpeg"),
        fileName: z.string().default("id_document"),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const buffer = Buffer.from(input.base64, "base64");
      if (buffer.length > 10485760) {
        throw new TRPCError({
          code: "PAYLOAD_TOO_LARGE",
          message: "File must be under 10MB",
        });
      }

      const profile = await getBabysitterProfile(ctx.user.id);
      if (profile?.idDocumentKey) {
        await storageDelete(profile.idDocumentKey);
      }

      const key = `babysitters/${ctx.user.id}/id_${Date.now()}_${input.fileName}`;
      const { url, key: finalKey } = await storagePut(
        key,
        buffer,
        input.mimeType
      );
      await upsertBabysitterProfile(ctx.user.id, {
        idDocumentUrl: url,
        idDocumentKey: finalKey,
        verificationStatus: "pending",
      });
      return { success: true, url };
    }),

  submitVerification: protectedProcedure
    .input(
      z.object({
        idBase64: z.string(),
        idMimeType: z.string(),
        selfieBase64: z.string(),
        selfieMimeType: z.string(),
        liveSelfieBase64: z.string().optional(),
        liveSelfieMimeType: z.string().optional(),
        faceMatchScore: z.number().optional(),
        proofOfAddressBase64: z.string().optional(),
        proofOfAddressMimeType: z.string().optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const userId = ctx.user.id;
      console.log("[SubmitVerification] Starting for user:", userId);

      const ALLOWED_MIMES = [
        "image/jpeg",
        "image/jpg",
        "image/png",
        "image/webp",
        "image/gif",
        "application/pdf",
        "application/msword",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "application/vnd.ms-excel",
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "text/plain",
        "text/csv",
        "application/rtf",
        "application/vnd.oasis.opendocument.text",
      ];
      const validateMime = (mime: string) => {
        if (!ALLOWED_MIMES.includes(mime.toLowerCase())) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: `Unsupported file type: ${mime}. Please upload JPG, PNG, WEBP, GIF, PDF, DOC, DOCX, XLS, XLSX, TXT, CSV, or RTF.`,
          });
        }
      };

      validateMime(input.idMimeType);
      validateMime(input.selfieMimeType);
      if (input.liveSelfieMimeType) validateMime(input.liveSelfieMimeType);
      if (input.proofOfAddressMimeType)
        validateMime(input.proofOfAddressMimeType);

      const getExtFromMime = (mimeType: string): string => {
        const map: Record<string, string> = {
          "image/jpeg": ".jpg",
          "image/jpg": ".jpg",
          "image/png": ".png",
          "image/webp": ".webp",
          "image/gif": ".gif",
          "application/pdf": ".pdf",
          "application/msword": ".doc",
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document":
            ".docx",
          "application/vnd.ms-excel": ".xls",
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet":
            ".xlsx",
          "text/plain": ".txt",
          "text/csv": ".csv",
          "application/rtf": ".rtf",
          "application/vnd.oasis.opendocument.text": ".odt",
        };
        return map[mimeType] || ".bin";
      };

      try {
        const profile = await getBabysitterProfile(userId);
        if (profile?.idDocumentKey)
          await storageDelete(profile.idDocumentKey);
        if (profile?.selfieWithIdKey)
          await storageDelete(profile.selfieWithIdKey);
        if (profile?.liveSelfieKey)
          await storageDelete(profile.liveSelfieKey);
        if (profile?.proofOfAddressKey)
          await storageDelete(profile.proofOfAddressKey);

        console.log("[SubmitVerification] Uploading ID document...");

        if (ENV.adminEmail) {
          const { sendAdminAlertEmail } = await import("../_core/email");
          sendAdminAlertEmail(
            "New Verification Submitted",
            `A new verification has been submitted by babysitter ID: ${userId}`
          ).catch(error =>
            handleEmailError(
              error,
              "admin_alert",
              ENV.adminEmail,
              undefined
            )
          );
        }

        const idExt = getExtFromMime(input.idMimeType);
        const idKey = `verifications/${userId}/government-id-${Date.now()}${idExt}`;
        const idBuffer = Buffer.from(input.idBase64, "base64");
        const { url: idUrl, key: finalIdKey } = await storagePut(
          idKey,
          idBuffer,
          input.idMimeType
        );
        console.log("[SubmitVerification] ID uploaded successfully");

        console.log("[SubmitVerification] Uploading selfie...");
        const selfieExt = getExtFromMime(input.selfieMimeType);
        const selfieKey = `verifications/${userId}/selfie-${Date.now()}${selfieExt}`;
        const selfieBuffer = Buffer.from(input.selfieBase64, "base64");
        const { url: selfieUrl, key: finalSelfieKey } = await storagePut(
          selfieKey,
          selfieBuffer,
          input.selfieMimeType
        );
        console.log("[SubmitVerification] Selfie uploaded successfully");

        let liveSelfieUrl, finalLiveSelfieKey;
        if (input.liveSelfieBase64) {
          console.log("[SubmitVerification] Uploading live selfie...");
          const liveExt = getExtFromMime(input.liveSelfieMimeType!);
          const liveKey = `verifications/${userId}/live-selfie-${Date.now()}${liveExt}`;
          const liveBuffer = Buffer.from(input.liveSelfieBase64, "base64");
          const { url, key } = await storagePut(
            liveKey,
            liveBuffer,
            input.liveSelfieMimeType!
          );
          liveSelfieUrl = url;
          finalLiveSelfieKey = key;
          console.log(
            "[SubmitVerification] Live selfie uploaded successfully"
          );
        }

        let proofUrl, finalProofKey;
        if (input.proofOfAddressBase64) {
          console.log("[SubmitVerification] Uploading proof of address...");
          const proofExt = getExtFromMime(input.proofOfAddressMimeType!);
          const proofKey = `verifications/${userId}/proof-of-address-${Date.now()}${proofExt}`;
          const proofBuffer = Buffer.from(
            input.proofOfAddressBase64,
            "base64"
          );
          const { url, key } = await storagePut(
            proofKey,
            proofBuffer,
            input.proofOfAddressMimeType!
          );
          proofUrl = url;
          finalProofKey = key;
          console.log("[SubmitVerification] Proof uploaded successfully");
        }

        const updateData: any = {
          idDocumentUrl: idUrl,
          idDocumentKey: finalIdKey,
          selfieWithIdUrl: selfieUrl,
          selfieWithIdKey: finalSelfieKey,
          liveSelfieUrl,
          liveSelfieKey: finalLiveSelfieKey,
          verificationStatus: "pending",
          verificationSubmittedAt: new Date()
            .toISOString()
            .slice(0, 19)
            .replace("T", " "),
          faceMatchScore: input.faceMatchScore || null,
        };

        if (proofUrl) updateData.proofOfAddressUrl = proofUrl;
        if (finalProofKey) updateData.proofOfAddressKey = finalProofKey;

        console.log("[SubmitVerification] Updating database...");
        await upsertBabysitterProfile(userId, updateData);
        console.log("[SubmitVerification] Database updated");

        getAdminUsers()
          .then((admins: any[]) => {
            console.log(
              "[SubmitVerification] Notifying admins:",
              admins.length
            );
            admins.forEach((admin: any) => {
              createNotification({
                userId: admin.id,
                type: "verification_update",
                title: "New Verification Submission",
                message: `A babysitter has submitted documents for verification.`,
              }).catch(err =>
                console.warn("[SubmitVerification] Failed to notify admin:", err)
              );
            });
          })
          .catch(err =>
            console.warn("[SubmitVerification] Failed to get admin users:", err)
          );

        console.log("[SubmitVerification] Completed successfully");
        return { success: true };
      } catch (error) {
        console.error("[SubmitVerification] Error:", error);
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Failed to submit verification. Please try again.",
        });
      }
    }),

  setAvailability: protectedProcedure
    .input(
      z.object({
        slots: z.array(
          z.object({
            dayOfWeek: z.string().optional(),
            specificDate: z.string().optional(),
            startTime: z.string(),
            endTime: z.string(),
            isAvailable: z.boolean().default(true),
          })
        ),
      })
    )
    .mutation(async ({ ctx, input }) => {
      await setAvailabilitySlots(ctx.user.id, input.slots);
      return { success: true };
    }),

  getAvailability: protectedProcedure.query(async ({ ctx }) => {
    return getAvailabilitySlots(ctx.user.id);
  }),

  getBlockedDates: protectedProcedure.query(async ({ ctx }) => {
    return getBlockedDates(ctx.user.id);
  }),

  blockDate: protectedProcedure
    .input(z.object({ date: z.string(), reason: z.string().optional() }))
    .mutation(async ({ ctx, input }) => {
      await addBlockedDate(ctx.user.id, input.date, input.reason);
      return { success: true };
    }),

  unblockDate: protectedProcedure
    .input(z.object({ id: z.number() }))
    .mutation(async ({ ctx, input }) => {
      await removeBlockedDate(input.id, ctx.user.id);
      return { success: true };
    }),

  addBlockedDate: protectedProcedure
    .input(z.object({ date: z.string(), reason: z.string().optional() }))
    .mutation(async ({ ctx, input }) => {
      await addBlockedDate(ctx.user.id, input.date, input.reason);
      return { success: true };
    }),

  removeBlockedDate: protectedProcedure
    .input(z.object({ id: z.number() }))
    .mutation(async ({ ctx, input }) => {
      await removeBlockedDate(input.id, ctx.user.id);
      return { success: true };
    }),

  earnings: protectedProcedure
    .input(
      z
        .object({
          startDate: z.string().optional(),
          endDate: z.string().optional(),
        })
        .optional()
    )
    .query(async ({ ctx, input }) => {
      const allBookings = await getBookingsForUser(
        ctx.user.id,
        "babysitter",
        input
      );
      const completed = allBookings.filter(
        (b: any) => b.status === "completed"
      );
      const totalEarnings = completed.reduce(
        (sum: number, b: any) => sum + Number(b.babysitterPayout ?? 0),
        0
      );
      const totalSessions = completed.length;
      const totalHours = completed.reduce(
        (sum: number, b: any) => sum + Number(b.totalHours ?? 0),
        0
      );
      const totalBookings = allBookings.length;
      const pendingPayout = completed
        .filter((b: any) => !b.payoutReleasedAt)
        .reduce(
          (sum: number, b: any) => sum + Number(b.babysitterPayout ?? 0),
          0
        );

      const profile = await getBabysitterProfile(ctx.user.id);

      const enrichedBookings = await Promise.all(
        completed.map(async (b: any) => {
          const parent = await getUserById(b.parentId);
          return { ...b, parentName: parent?.name ?? "N/A" };
        })
      );

      return {
        totalEarnings,
        totalSessions,
        totalHours,
        totalBookings,
        pendingPayout,
        bookings: enrichedBookings,
        stripeConnectOnboarded: profile?.stripeConnectOnboarded ?? false,
        country: profile?.country ?? "US",
        payoutMethod: profile?.payoutMethod ?? "stripe_connect",
        payoutDetails: profile?.payoutDetails ?? null,
        mpesaVerified: profile?.mpesaVerified ?? false,
        mpesaPhone: profile?.mpesaPhone ?? null,
      };
    }),

  addCertification: protectedProcedure
    .input(
      z.object({
        name: z.string(),
        issuedBy: z.string().optional(),
        base64: z.string().max(14000000),
        mimeType: z.string(),
        fileName: z.string().optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const ALLOWED_MIMES = [
        "image/jpeg",
        "image/png",
        "image/webp",
        "image/gif",
        "application/pdf",
      ];
      if (!ALLOWED_MIMES.includes(input.mimeType.toLowerCase())) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: `Unsupported file type: ${input.mimeType}. Please upload JPG, PNG, WEBP, or PDF.`,
        });
      }

      const buffer = Buffer.from(input.base64, "base64");
      if (buffer.length > 10485760) {
        throw new TRPCError({
          code: "PAYLOAD_TOO_LARGE",
          message: "File must be under 10MB",
        });
      }
      const key = `babysitters/${ctx.user.id}/cert_${Date.now()}_${input.fileName ?? "cert"}`;
      const { url, key: finalKey } = await storagePut(
        key,
        buffer,
        input.mimeType
      );

      await addCertification({
        babysitterId: ctx.user.id,
        name: input.name,
        issuedBy: input.issuedBy,
        documentUrl: url,
        documentKey: finalKey,
      });
      return { success: true };
    }),

  removeCertification: protectedProcedure
    .input(z.object({ id: z.number() }))
    .mutation(async ({ ctx, input }) => {
      const { removeCertification } = await import("../db");
      await removeCertification(input.id, ctx.user.id);
      return { success: true };
    }),
});
