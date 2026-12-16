import { io } from "socket.io-client";

let socket: ReturnType<typeof io> | null = null;

export function getSocket(): ReturnType<typeof io> {
  if (!socket) {
    socket = io(window.location.origin, {
      withCredentials: true,
      transports: ["websocket", "polling"],
    });

    socket.on("connect_error", err => {
      console.error("[Socket.io] Connection error:", err.message);
    });

    socket.on("disconnect", reason => {
      console.log("[Socket.io] Disconnected:", reason);
    });
  }
  return socket;
}

export function disconnectSocket() {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
}

export function reconnectSocket() {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
  getSocket();
}

export function joinBookingRoom(
  bookingId: number,
  callback?: (error?: string) => void
) {
  getSocket().emit("join:booking", { bookingId }, callback);
}

export function leaveBookingRoom(
  bookingId: number,
  callback?: (error?: string) => void
) {
  getSocket().emit("leave:booking", { bookingId }, callback);
}

export function sendMessage(
  bookingId: number,
  content: string,
  callback?: (error?: string) => void
) {
  getSocket().emit("message:send", { bookingId, content }, (error?: string) => {
    if (callback) callback(error);
  });
}

export function startTyping(bookingId: number) {
  getSocket().emit("typing:start", { bookingId });
}

export function stopTyping(bookingId: number) {
  getSocket().emit("typing:stop", { bookingId });
}

// Notification listener
export function onNotificationNew(
  callback: (data: {
    id: number;
    type: string;
    title: string;
    message: string;
  }) => void
) {
  getSocket().on("notification:new", callback);
}

export function offNotificationNew() {
  getSocket().off("notification:new");
}

// ── Sitter En Route ──────────────────────────────────────────────────────────
export function onSitterEnRoute(
  callback: (data: {
    bookingId: number;
    enRouteAt: string;
    estimatedMinutes?: number;
  }) => void
) {
  getSocket().on("sitter:enRoute", callback);
}

export function offSitterEnRoute() {
  getSocket().off("sitter:enRoute");
}

// ── Sitter Arrived ───────────────────────────────────────────────────────────
export function onSitterArrived(
  callback: (data: { bookingId: number; arrivedAt: string }) => void
) {
  getSocket().on("sitter:arrived", callback);
}

export function offSitterArrived() {
  getSocket().off("sitter:arrived");
}

// ── Live Location ────────────────────────────────────────────────────────────
export function emitSitterLocation(
  bookingId: number,
  latitude: number,
  longitude: number,
  heading?: number
) {
  getSocket().emit("sitter:locationUpdate", {
    bookingId,
    latitude,
    longitude,
    heading,
  });
}

export function onSitterLocationUpdate(
  callback: (data: {
    bookingId: number;
    latitude: number;
    longitude: number;
    heading?: number;
  }) => void
) {
  getSocket().on("sitter:locationUpdate", callback);
}

export function offSitterLocationUpdate() {
  getSocket().off("sitter:locationUpdate");
}

// ── Ticket Chat (Support) ────────────────────────────────────────────────────
export function joinTicketRoom(
  ticketId: number,
  callback?: (error?: string) => void
) {
  getSocket().emit("join:ticket", { ticketId }, callback);
}

export function leaveTicketRoom(
  ticketId: number,
  callback?: (error?: string) => void
) {
  getSocket().emit("leave:ticket", { ticketId }, callback);
}

export function onTicketMessageNew(
  callback: (data: {
    id: number;
    ticketId: number;
    senderId: number;
    senderRole: string;
    content: string;
    createdAt: string;
  }) => void
) {
  getSocket().on("ticket:message:new", callback);
}

export function offTicketMessageNew(handler?: (data: any) => void) {
  if (handler) {
    getSocket().off("ticket:message:new", handler);
  } else {
    getSocket().off("ticket:message:new");
  }
}

export function startTicketTyping(ticketId: number) {
  getSocket().emit("ticket:typing:start", { ticketId });
}

export function stopTicketTyping(ticketId: number) {
  getSocket().emit("ticket:typing:stop", { ticketId });
}

export function onTicketTypingStart(
  callback: (data: { userId: number }) => void
) {
  getSocket().on("ticket:typing:start", callback);
}

export function offTicketTypingStart(
  handler?: (data: { userId: number }) => void
) {
  if (handler) {
    getSocket().off("ticket:typing:start", handler);
  } else {
    getSocket().off("ticket:typing:start");
  }
}

export function onTicketTypingStop(
  callback: (data: { userId: number }) => void
) {
  getSocket().on("ticket:typing:stop", callback);
}

export function offTicketTypingStop(handler?: () => void) {
  if (handler) {
    getSocket().off("ticket:typing:stop", handler);
  } else {
    getSocket().off("ticket:typing:stop");
  }
}
