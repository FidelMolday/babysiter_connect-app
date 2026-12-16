import { TRPCError } from "@trpc/server";
import { z } from "zod";
import {
  protectedProcedure,
  adminProcedure,
  router,
} from "../_core/trpc";
import { storagePut } from "../storage";
import {
  createSupportTicket,
  getSupportTickets,
  markTicketMessagesRead,
  getTicketMessages,
  createTicketMessage,
  updateSupportTicket,
} from "../db";
import { sanitize } from "./_shared";

export const supportRouter = router({
  create: protectedProcedure
    .input(
      z.object({
        subject: z.string(),
        description: z.string(),
        imageBase64: z.string().max(1400000).optional(),
        imageMimeType: z.string().optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      let imageKey: string | undefined;
      let imageUrl: string | undefined;

      if (input.imageBase64) {
        const buffer = Buffer.from(input.imageBase64, "base64");

        if (buffer.length > 1048576) {
          throw new TRPCError({
            code: "PAYLOAD_TOO_LARGE",
            message: "Image must be under 1MB",
          });
        }

        const allowedMimes = ["image/jpeg", "image/png", "image/webp"];
        const mime = input.imageMimeType || "image/jpeg";
        if (!allowedMimes.includes(mime)) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Only JPG, PNG, and WebP images are allowed",
          });
        }

        const ext = mime.split("/")[1];
        const key = `support/${ctx.user.id}/${Date.now()}.${ext}`;
        const result = await storagePut(key, buffer, mime);
        imageKey = result.key;
        imageUrl = result.url;
      }

      await createSupportTicket({
        userId: ctx.user.id,
        subject: sanitize(input.subject),
        description: sanitize(input.description),
        imageKey,
        imageUrl,
      });
      return { success: true };
    }),
  myTickets: protectedProcedure.query(async ({ ctx }) => {
    return getSupportTickets(ctx.user.id);
  }),
  messages: router({
    list: protectedProcedure
      .input(z.object({ ticketId: z.number() }))
      .query(async ({ ctx, input }) => {
        const tickets = await getSupportTickets(ctx.user.id);
        const owns = tickets.find((t: any) => t.id === input.ticketId);
        if (!owns) throw new TRPCError({ code: "FORBIDDEN" });
        await markTicketMessagesRead(input.ticketId, ctx.user.id);
        return getTicketMessages(input.ticketId);
      }),
    send: protectedProcedure
      .input(
        z.object({
          ticketId: z.number(),
          content: z.string().min(1).max(5000),
        })
      )
      .mutation(async ({ ctx, input }) => {
        const tickets = await getSupportTickets(ctx.user.id);
        const owns = tickets.find((t: any) => t.id === input.ticketId);
        if (!owns) throw new TRPCError({ code: "FORBIDDEN" });
        const msg = await createTicketMessage({
          ticketId: input.ticketId,
          senderId: ctx.user.id,
          senderRole: ctx.user.appRole ?? "user",
          content: sanitize(input.content),
        });
        try {
          const { getIO } = await import("../_core/socket");
          const io = getIO();
          if (io) {
            io.to(`ticket:${input.ticketId}`).emit("ticket:message:new", {
              ...msg,
              id: msg.id,
              ticketId: input.ticketId,
              senderId: ctx.user.id,
              senderRole: ctx.user.appRole ?? "user",
              content: sanitize(input.content),
              createdAt: msg.createdAt,
            });
          }
        } catch (e) {
          console.error("[Socket] Failed to emit ticket:message:new", e);
        }
        return { success: true };
      }),

    ticketMessages: router({
      list: adminProcedure
        .input(z.object({ ticketId: z.number() }))
        .query(async ({ ctx, input }) => {
          await markTicketMessagesRead(input.ticketId, ctx.user.id);
          return getTicketMessages(input.ticketId);
        }),
      send: adminProcedure
        .input(
          z.object({
            ticketId: z.number(),
            content: z.string().min(1).max(5000),
          })
        )
        .mutation(async ({ ctx, input }) => {
          const msg = await createTicketMessage({
            ticketId: input.ticketId,
            senderId: ctx.user.id,
            senderRole: "admin",
            content: sanitize(input.content),
          });
          await updateSupportTicket(input.ticketId, {
            status: "in_progress",
          });
          try {
            const { getIO } = await import("../_core/socket");
            const io = getIO();
            if (io) {
              io.to(`ticket:${input.ticketId}`).emit("ticket:message:new", {
                ...msg,
                id: msg.id,
                ticketId: input.ticketId,
                senderId: ctx.user.id,
                senderRole: "admin",
                content: sanitize(input.content),
                createdAt: msg.createdAt,
              });
            }
          } catch (e) {
            console.error("[Socket] Failed to emit ticket:message:new", e);
          }
          return { success: true };
        }),
    }),
  }),
});
