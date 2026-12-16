import { Server, Socket } from "socket.io";
import { Server as HTTPServer } from "http";
import {
  markMessagesRead,
  createMessage as dbCreateMessage,
  getBookingById,
  getUserById,
  getSupportTicketById,
  createNotification,
  updateSitterActivity,
  clearSitterActivity,
  computeSitterResponseTime,
} from "../db";
import { jwtVerify } from "jose";
import { parse as parseCookieHeader } from "cookie";
import { COOKIE_NAME } from "@shared/const";

export interface ServerToClientEvents {
  "message:new": (data: {
    id: number;
    bookingId: number;
    senderId: number;
    content: string;
    sentAt: Date;
  }) => void;
  "message:read": (data: { messageId: number }) => void;
  "typing:start": (data: { userId: number }) => void;
  "typing:stop": (data: { userId: number }) => void;
  "notification:new": (data: {
    id: number;
    type: string;
    title: string;
    message: string;
  }) => void;
  "session:started": (data: {
    bookingId: number;
    checkedInAt: string;
    startLatitude?: number;
    startLongitude?: number;
    locationConfirmed: boolean;
  }) => void;
  "session:ended": (data: {
    bookingId: number;
    checkedOutAt: string;
    durationMinutes: number;
    locationConfirmed: boolean;
  }) => void;
  "emergency:alert": (data: {
    bookingId: number;
    timestamp: string;
    babysitterName: string;
  }) => void;
  "payout:status": (data: {
    bookingId: number;
    status: "queued" | "processing" | "completed" | "failed";
    message?: string;
  }) => void;
  "sitter:enRoute": (data: {
    bookingId: number;
    enRouteAt: string;
    estimatedMinutes?: number;
  }) => void;
  "sitter:arrived": (data: { bookingId: number; arrivedAt: string }) => void;
  "sitter:locationUpdate": (data: {
    bookingId: number;
    latitude: number;
    longitude: number;
    heading?: number;
  }) => void;
  "ticket:message:new": (data: {
    id: number;
    ticketId: number;
    senderId: number;
    senderRole: string;
    content: string;
    createdAt: string;
  }) => void;
  "ticket:typing:start": (data: { userId: number }) => void;
  "ticket:typing:stop": (data: { userId: number }) => void;
}

export interface ClientToServerEvents {
  "message:send": (
    data: { bookingId: number; content: string },
    callback: (error?: string) => void
  ) => void;
  "message:markRead": (
    data: { bookingId: number; messageIds: number[] },
    callback: (error?: string) => void
  ) => void;
  "typing:start": (data: { bookingId: number }) => void;
  "typing:stop": (data: { bookingId: number }) => void;
  "join:booking": (
    data: { bookingId: number },
    callback: (error?: string) => void
  ) => void;
  "leave:booking": (
    data: { bookingId: number },
    callback: (error?: string) => void
  ) => void;
  "sitter:locationUpdate": (data: {
    bookingId: number;
    latitude: number;
    longitude: number;
    heading?: number;
  }) => void;
  "join:ticket": (
    data: { ticketId: number },
    callback: (error?: string) => void
  ) => void;
  "leave:ticket": (
    data: { ticketId: number },
    callback: (error?: string) => void
  ) => void;
  "ticket:typing:start": (data: { ticketId: number }) => void;
  "ticket:typing:stop": (data: { ticketId: number }) => void;
}

export interface InterServerEvents {
  ping: () => void;
}

export interface SocketData {
  userId: number;
  userRole: "parent" | "babysitter" | "admin";
}

let _io: Server<
  ClientToServerEvents,
  ServerToClientEvents,
  InterServerEvents,
  SocketData
> | null = null;

export function getIO() {
  return _io;
}

export function setupSocketIO(httpServer: HTTPServer) {
  const io = new Server<
    ClientToServerEvents,
    ServerToClientEvents,
    InterServerEvents,
    SocketData
  >(httpServer, {
    cors: {
      origin:
        process.env.NODE_ENV === "production" ? process.env.FRONTEND_URL : "*",
      methods: ["GET", "POST"],
      credentials: true,
    },
  });

  // Auth middleware to populate socket.data from JWT cookie
  io.use(async (socket, next) => {
    try {
      const cookies = parseCookieHeader(socket.handshake.headers.cookie ?? "");
      const sessionCookie = cookies[COOKIE_NAME];
      console.log(
        `[Socket.io] Auth attempt, cookie present: ${!!sessionCookie}`
      );

      if (!sessionCookie) {
        return next(new Error("Unauthorized - no session"));
      }

      if (!process.env.JWT_SECRET) {
        return next(new Error("Server configuration error"));
      }
      const secret = new TextEncoder().encode(process.env.JWT_SECRET);
      const { payload } = await jwtVerify(sessionCookie, secret);
      const userId = payload.userId as number;

      if (!userId) {
        return next(new Error("Unauthorized - invalid token"));
      }

      socket.data.userId = userId;
      let user = null;
      for (let i = 0; i < 3; i++) {
        try {
          user = await getUserById(userId);
          break;
        } catch (e: any) {
          const isConnError =
            e?.cause?.message?.includes("Connection terminated unexpectedly") ||
            e?.cause?.message?.includes("remaining connection slots") ||
            e?.cause?.code === "ECONNRESET";
          if (i >= 2 || !isConnError) throw e;
          await new Promise(r => setTimeout(r, 1000 * (i + 1)));
        }
      }
      const isUserAdmin = user?.role === "admin" || user?.appRole === "admin";
      socket.data.userRole = isUserAdmin
        ? "admin"
        : ((user?.appRole ?? user?.role ?? "parent") as SocketData["userRole"]);
      console.log(
        `[Socket.io] Authenticated user ${userId} role=${socket.data.userRole}`
      );
      next();
    } catch (error) {
      console.error("[Socket.io] Auth error:", error);
      next(new Error("Unauthorized"));
    }
  });

  io.on("connection", socket => {
    console.log(
      `[Socket.io] User connected: ${socket.id}, userId: ${socket.data.userId}`
    );

    // Set up presence heartbeat for babysitters
    let presenceInterval: NodeJS.Timeout | null = null;
    if (socket.data.userRole === "babysitter") {
      updateSitterActivity(socket.data.userId).catch(e =>
        console.error(
          `[Socket.io] Failed to update activity for user ${socket.data.userId} on connection:`,
          e
        )
      );

      presenceInterval = setInterval(
        () => {
          updateSitterActivity(socket.data.userId).catch(e =>
            console.error(
              `[Socket.io] Failed to update activity for user ${socket.data.userId} on heartbeat:`,
              e
            )
          );
        },
        2 * 60 * 1000
      ); // every 2 minutes
    }

    // Join a private room for the user to receive global notifications
    const userRoom = `user:${socket.data.userId}`;
    socket.join(userRoom);
    console.log(
      `[Socket.io] User ${socket.data.userId} joined private room ${userRoom}`
    );

    // Join a booking room (authorized: must be parent or babysitter of the booking)
    socket.on("join:booking", async (data, callback) => {
      try {
        const booking = await getBookingById(data.bookingId);
        if (
          !booking ||
          (booking.parentId !== socket.data.userId &&
            booking.babysitterId !== socket.data.userId)
        ) {
          if (typeof callback === "function") callback("Unauthorized");
          return;
        }
        const room = `booking:${data.bookingId}`;
        socket.join(room);
        console.log(
          `[Socket.io] User ${socket.data.userId} joined room ${room}`
        );
        if (typeof callback === "function") callback();
      } catch (error) {
        if (typeof callback === "function") callback((error as Error).message);
      }
    });

    // Leave a booking room
    socket.on("leave:booking", (data, callback) => {
      try {
        const room = `booking:${data.bookingId}`;
        socket.leave(room);
        console.log(`[Socket.io] User ${socket.data.userId} left room ${room}`);
        if (typeof callback === "function") callback();
      } catch (error) {
        console.error("[Socket.io] Error leaving room:", error);
        if (typeof callback === "function") callback((error as Error).message);
      }
    });

    // Send a message (authorized: must be participant of the booking)
    socket.on("message:send", async (data, callback) => {
      try {
        const booking = await getBookingById(data.bookingId);
        if (
          !booking ||
          (booking.parentId !== socket.data.userId &&
            booking.babysitterId !== socket.data.userId)
        ) {
          if (typeof callback === "function") callback("Unauthorized");
          return;
        }
        const room = `booking:${data.bookingId}`;
        console.log(
          `[Socket.io] User ${socket.data.userId} sending message to room ${room}`
        );

        const message = await dbCreateMessage({
          bookingId: data.bookingId,
          senderId: socket.data.userId,
          content: data.content,
          sentAt: new Date(),
        });

        console.log(
          `[Socket.io] Message saved, ID: ${message.id}, broadcasting to room ${room}`
        );

        // Track sitter activity and response time
        if (booking.babysitterId === socket.data.userId) {
          updateSitterActivity(socket.data.userId).catch(e =>
            console.error("[Socket] Failed to update activity:", e)
          );
          computeSitterResponseTime(data.bookingId, socket.data.userId).catch(
            e => console.error("[Socket] Failed to compute response time:", e)
          );
        }

        // Broadcast to ALL users in the booking room (including sender)
        io.in(room).emit("message:new", {
          id: message.id ?? Date.now(),
          bookingId: data.bookingId,
          senderId: socket.data.userId,
          content: data.content,
          sentAt: message.sentAt ?? new Date(),
        });

        // Send notification to recipient
        try {
          const booking = await getBookingById(data.bookingId);
          if (booking) {
            const recipientId =
              booking.parentId === socket.data.userId
                ? booking.babysitterId
                : booking.parentId;
            const sender = await getUserById(socket.data.userId);
            const senderName = sender?.name || "A user";

            const notification = await createNotification({
              userId: recipientId,
              type: "new_message",
              title: "New Message",
              message: `You have a new message from ${senderName}`,
              relatedId: data.bookingId,
            });

            // Emit real-time notification to the recipient's private user room
            io.to(`user:${recipientId}`).emit("notification:new", {
              id: notification?.id ?? Date.now(),
              type: "new_message",
              title: "New Message",
              message: `You have a new message from ${senderName}`,
              relatedId: data.bookingId,
            } as any);

            console.log(
              `[Socket.io] Sent real-time notification to user ${recipientId}`
            );
          }
        } catch (notifError) {
          console.error("[Socket.io] Error sending notification:", notifError);
        }

        callback();
      } catch (error) {
        console.error(`[Socket.io] Error sending message:`, error);
        callback((error as Error).message);
      }
    });

    // Mark messages as read
    socket.on("message:markRead", async (data, callback) => {
      try {
        // Mark all messages in the booking as read
        await markMessagesRead(data.bookingId, socket.data.userId);
        const room = `booking:${data.bookingId}`;

        // Notify other users that messages were read
        socket.to(room).emit("message:read", {
          messageId: data.messageIds[0],
        });

        callback();
      } catch (error) {
        callback((error as Error).message);
      }
    });

    // Typing indicators
    socket.on("typing:start", data => {
      const room = `booking:${data.bookingId}`;
      socket.to(room).emit("typing:start", {
        userId: socket.data.userId,
      });
    });

    socket.on("typing:stop", data => {
      const room = `booking:${data.bookingId}`;
      socket.to(room).emit("typing:stop", {
        userId: socket.data.userId,
      });
    });

    // Sitter broadcasts live location to the booking room
    socket.on("sitter:locationUpdate", data => {
      const room = `booking:${data.bookingId}`;
      socket.to(room).emit("sitter:locationUpdate", {
        bookingId: data.bookingId,
        latitude: data.latitude,
        longitude: data.longitude,
        heading: data.heading,
      });
    });

    // ── Ticket rooms (support chat) ──────────────────────────────────────────
    socket.on("join:ticket", async (data, callback) => {
      try {
        const ticket = await getSupportTicketById(data.ticketId);
        const isAdmin = socket.data.userRole === "admin";
        if (!ticket || (ticket.userId !== socket.data.userId && !isAdmin)) {
          if (typeof callback === "function") callback("Unauthorized");
          return;
        }
        const room = `ticket:${data.ticketId}`;
        socket.join(room);
        if (typeof callback === "function") callback();
      } catch (error) {
        if (typeof callback === "function") callback((error as Error).message);
      }
    });

    socket.on("leave:ticket", (data, callback) => {
      try {
        const room = `ticket:${data.ticketId}`;
        socket.leave(room);
        if (typeof callback === "function") callback();
      } catch (error) {
        if (typeof callback === "function") callback((error as Error).message);
      }
    });

    socket.on("ticket:typing:start", data => {
      const room = `ticket:${data.ticketId}`;
      socket
        .to(room)
        .emit("ticket:typing:start", { userId: socket.data.userId });
    });

    socket.on("ticket:typing:stop", data => {
      const room = `ticket:${data.ticketId}`;
      socket
        .to(room)
        .emit("ticket:typing:stop", { userId: socket.data.userId });
    });

    socket.on("disconnect", () => {
      console.log(`[Socket.io] User disconnected: ${socket.id}`);
      if (presenceInterval) {
        clearInterval(presenceInterval);
      }
      if (socket.data.userRole === "babysitter") {
        clearSitterActivity(socket.data.userId).catch(e =>
          console.error(
            `[Socket.io] Failed to clear activity for user ${socket.data.userId} on disconnect:`,
            e
          )
        );
      }
    });
  });

  _io = io;
  return io;
}

export function emitSessionStarted(
  bookingId: number,
  parentId: number,
  babysitterId: number,
  data: {
    checkedInAt: string;
    startLatitude?: number;
    startLongitude?: number;
    locationConfirmed: boolean;
  }
) {
  if (!_io) return;
  _io.to(`user:${parentId}`).emit("session:started", { bookingId, ...data });
  _io
    .to(`user:${babysitterId}`)
    .emit("session:started", { bookingId, ...data });
}

export function emitSessionEnded(
  bookingId: number,
  parentId: number,
  babysitterId: number,
  data: {
    checkedOutAt: string;
    durationMinutes: number;
    locationConfirmed: boolean;
  }
) {
  if (!_io) return;
  _io.to(`user:${parentId}`).emit("session:ended", { bookingId, ...data });
  _io.to(`user:${babysitterId}`).emit("session:ended", { bookingId, ...data });
}

export function emitEmergencyAlert(
  bookingId: number,
  parentId: number,
  data: { timestamp: string; babysitterName: string }
) {
  if (!_io) return;
  _io.to(`user:${parentId}`).emit("emergency:alert", { bookingId, ...data });
}

export function emitSitterEnRoute(
  bookingId: number,
  parentId: number,
  babysitterId: number,
  data: { enRouteAt: string; estimatedMinutes?: number }
) {
  if (!_io) return;
  _io.to(`user:${parentId}`).emit("sitter:enRoute", { bookingId, ...data });
  _io.to(`user:${babysitterId}`).emit("sitter:enRoute", { bookingId, ...data });
}

export function emitSitterArrived(
  bookingId: number,
  parentId: number,
  babysitterId: number,
  data: { arrivedAt: string }
) {
  if (!_io) return;
  _io.to(`user:${parentId}`).emit("sitter:arrived", { bookingId, ...data });
  _io.to(`user:${babysitterId}`).emit("sitter:arrived", { bookingId, ...data });
}

export function emitPayoutStatus(
  bookingId: number,
  parentId: number,
  babysitterId: number,
  status: "queued" | "processing" | "completed" | "failed",
  message?: string
) {
  if (!_io) return;
  const data = { bookingId, status, message };
  _io.to(`user:${parentId}`).emit("payout:status", data);
  _io.to(`user:${babysitterId}`).emit("payout:status", data);
}
