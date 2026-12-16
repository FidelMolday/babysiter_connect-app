import {
  pgTable,
  pgEnum,
  serial,
  integer,
  date,
  time,
  timestamp,
  text,
  numeric,
  varchar,
  boolean,
  unique,
  index,
  primaryKey,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

export const verificationStatusEnum = pgEnum("verification_status", [
  "not_submitted",
  "pending",
  "verified",
  "rejected",
  "suspended",
]);
export const backgroundCheckStatusEnum = pgEnum("background_check_status", [
  "not_started",
  "pending",
  "clear",
  "consider",
  "suspended",
]);
export const verificationConfidenceEnum = pgEnum("verification_confidence", [
  "low",
  "medium",
  "high",
]);
export const bookingTypeEnum = pgEnum("booking_type", [
  "hourly",
  "daily",
  "monthly",
]);
export const bookingStatusEnum = pgEnum("booking_status", [
  "pending",
  "confirmed",
  "completed",
  "cancelled",
  "disputed",
  "refunded",
]);
export const cancelledByEnum = pgEnum("cancelled_by", [
  "parent",
  "babysitter",
  "system",
  "admin",
]);
export const sessionStatusEnum = pgEnum("session_status", [
  "scheduled",
  "active",
  "completed",
]);
export const resolutionEnum = pgEnum("resolution", [
  "refunded",
  "payout_released",
]);
export const bookingPayoutStatusEnum = pgEnum("booking_payout_status", [
  "none",
  "queued",
  "processing",
  "completed",
  "failed",
]);
export const repeatFrequencyEnum = pgEnum("repeat_frequency", [
  "none",
  "weekly",
  "biweekly",
  "monthly",
]);
export const eventTypeEnum = pgEnum("event_type", [
  "session_start",
  "session_end",
  "emergency_alert",
]);
export const payoutMethodEnum = pgEnum("payout_method", ["mpesa", "stripe"]);
export const payoutQueueStatusEnum = pgEnum("payout_queue_status", [
  "pending",
  "processing",
  "completed",
  "failed",
  "cancelled",
]);
export const supportTicketStatusEnum = pgEnum("support_ticket_status", [
  "open",
  "in_progress",
  "resolved",
  "closed",
]);
export const userRoleEnum = pgEnum("user_role", ["user", "admin"]);
export const appRoleEnum = pgEnum("app_role", [
  "parent",
  "babysitter",
  "admin",
]);

export const availabilitySlots = pgTable(
  "availability_slots",
  {
    id: serial().notNull(),
    babysitterId: integer().notNull(),
    dayOfWeek: integer(),
    specificDate: date({ mode: "string" }),
    startTime: time().notNull(),
    endTime: time().notNull(),
    isRecurring: boolean().default(true),
    createdAt: timestamp({ mode: "string" })
      .default(sql`(now())`)
      .notNull(),
  },
  table => [
    index("idx_availability_babysitter").on(table.babysitterId),
    primaryKey({ columns: [table.id], name: "availability_slots_id" }),
  ]
);

export const babysitterProfiles = pgTable(
  "babysitter_profiles",
  {
    id: serial().notNull(),
    userId: integer().notNull(),
    bio: text(),
    hourlyRate: numeric({ precision: 8, scale: 2 }),
    dailyRate: numeric({ precision: 8, scale: 2 }),
    monthlyRate: numeric({ precision: 8, scale: 2 }),
    yearsExperience: integer(),
    locationLat: numeric({ precision: 10, scale: 8 }),
    locationLng: numeric({ precision: 11, scale: 8 }),
    city: varchar({ length: 100 }),
    zipCode: varchar({ length: 20 }),
    address: text(),
    languages: text(),
    certifications: text(),
    specialNeedsExperience: boolean().default(false),
    servicesOffered: text(),
    verificationStatus: verificationStatusEnum().default("not_submitted"),
    backgroundCheckStatus: backgroundCheckStatusEnum().default("not_started"),
    idDocumentUrl: text(),
    idDocumentKey: text(),
    averageRating: numeric({ precision: 3, scale: 2 }).default("0.00"),
    totalReviews: integer().default(0),
    responseRate: integer().default(100),
    stripeConnectAccountId: text(),
    stripeConnectOnboarded: boolean().default(false),
    createdAt: timestamp({ mode: "string" })
      .default(sql`(now())`)
      .notNull(),
    updatedAt: timestamp({ mode: "string" })
      .default(sql`(now())`)
      .notNull(),
    selfieWithIdUrl: text(),
    selfieWithIdKey: text(),
    proofOfAddressUrl: text(),
    proofOfAddressKey: text(),
    verificationSubmittedAt: timestamp({ mode: "string" }),
    verificationReviewedAt: timestamp({ mode: "string" }),
    adminNote: text(),
    liveSelfieUrl: text(),
    liveSelfieKey: text(),
    faceMatchScore: numeric({ precision: 3, scale: 2 }),
    livenessScore: numeric({ precision: 3, scale: 2 }),
    verificationConfidence: verificationConfidenceEnum(),
    currency: varchar({ length: 3 }).default("USD"),
    county: varchar({ length: 100 }),
    country: varchar({ length: 100 }).default("US"),
    payoutMethod: varchar({ length: 20 }).default("stripe_connect"),
    payoutDetails: text(),
    isFeatured: boolean().default(false),
    mpesaPhone: varchar({ length: 15 }),
    mpesaVerified: boolean().default(false),
    mpesaVerifiedAt: timestamp({ mode: "string" }),
    mpesaVerificationRef: varchar({ length: 100 }),
    lastActiveAt: timestamp({ mode: "string" }),
    averageResponseMinutes: integer().default(0),
    dateOfBirth: date({ mode: "string" }),
  },
  table => [primaryKey({ columns: [table.id], name: "babysitter_profiles_id" })]
);

export const blockedDates = pgTable(
  "blocked_dates",
  {
    id: serial().notNull(),
    babysitterId: integer().notNull(),
    blockedDate: date({ mode: "string" }).notNull(),
    reason: text(),
    createdAt: timestamp({ mode: "string" })
      .default(sql`(now())`)
      .notNull(),
  },
  table => [
    index("idx_blocked_babysitter").on(table.babysitterId),
    index("idx_blocked_date").on(table.blockedDate),
    primaryKey({ columns: [table.id], name: "blocked_dates_id" }),
  ]
);

export const bookings = pgTable(
  "bookings",
  {
    id: serial().notNull(),
    parentId: integer().notNull(),
    babysitterId: integer().notNull(),
    sessionDate: date({ mode: "string" }).notNull(),
    bookingType: bookingTypeEnum().default("hourly").notNull(),
    endDate: date({ mode: "string" }),
    startTime: time(),
    endTime: time(),
    totalHours: numeric({ precision: 4, scale: 2 }),
    numberOfDays: integer(),
    grossAmount: numeric({ precision: 8, scale: 2 }),
    platformFee: numeric({ precision: 8, scale: 2 }),
    totalAmount: numeric({ precision: 8, scale: 2 }),
    babysitterPayout: numeric({ precision: 8, scale: 2 }),
    status: bookingStatusEnum().default("pending"),
    parentMessage: text(),
    cancellationReason: text(),
    cancelledBy: cancelledByEnum(),
    stripePaymentIntentId: text(),
    stripeCustomerId: text(),
    payoutReleasedAt: timestamp({ mode: "string" }),
    acceptDeadline: timestamp({ mode: "string" }),
    reviewedByParent: boolean().default(false),
    reviewedByBabysitter: boolean().default(false),
    createdAt: timestamp({ mode: "string" })
      .default(sql`(now())`)
      .notNull(),
    updatedAt: timestamp({ mode: "string" })
      .default(sql`(now())`)
      .notNull(),
    completedAt: timestamp({ mode: "string" }),
    currency: varchar({ length: 3 }).default("USD"),
    reminderSent: boolean().default(false),
    pinCode: varchar({ length: 255 }),
    sessionStatus: sessionStatusEnum().default("scheduled"),
    checkedInAt: timestamp({ mode: "string" }),
    checkedOutAt: timestamp({ mode: "string" }),
    startLatitude: numeric({ precision: 10, scale: 8 }),
    startLongitude: numeric({ precision: 11, scale: 8 }),
    endLatitude: numeric({ precision: 10, scale: 8 }),
    endLongitude: numeric({ precision: 11, scale: 8 }),
    durationMinutes: integer(),
    locationConfirmed: boolean().default(false),
    failedPinAttempts: integer().default(0),
    lockedUntil: timestamp({ mode: "string" }),
    resolvedById: integer(),
    resolvedAt: timestamp({ mode: "string" }),
    resolution: resolutionEnum(),
    isEmergency: boolean().default(false),
    agreedToCancellationPolicy: timestamp({ mode: "string" }),
    payoutStatus: bookingPayoutStatusEnum().default("none").notNull(),
    enRouteAt: timestamp({ mode: "string" }),
    arrivedAt: timestamp({ mode: "string" }),
    estimatedMinutes: integer(),
    repeatFrequency: repeatFrequencyEnum().default("none").notNull(),
    repeatInterval: integer().default(1),
    repeatEndDate: date({ mode: "string" }),
    parentBookingId: integer(),
  },
  table => [
    index("idx_bookings_parent").on(table.parentId),
    index("idx_bookings_babysitter").on(table.babysitterId),
    index("idx_bookings_status").on(table.status),
    index("idx_bookings_session_status").on(table.sessionStatus),
    index("idx_bookings_completed_at").on(table.completedAt),
    index("idx_bookings_unique_slot").on(
      table.babysitterId,
      table.sessionDate,
      table.startTime
    ),
    index("idx_bookings_parent_booking").on(table.parentBookingId),
    primaryKey({ columns: [table.id], name: "bookings_id" }),
  ]
);

export const sessionEvents = pgTable(
  "session_events",
  {
    id: serial().notNull(),
    bookingId: integer().notNull(),
    babysitterId: integer().notNull(),
    parentId: integer().notNull(),
    eventType: eventTypeEnum().notNull(),
    timestamp: timestamp({ mode: "string" })
      .default(sql`(now())`)
      .notNull(),
    latitude: numeric({ precision: 10, scale: 8 }),
    longitude: numeric({ precision: 11, scale: 8 }),
    gpsAvailable: boolean().default(true),
    notes: text(),
  },
  table => [
    index("idx_session_events_booking").on(table.bookingId),
    index("idx_session_events_type").on(table.eventType),
    primaryKey({ columns: [table.id], name: "session_events_id" }),
  ]
);

export const gpsTrail = pgTable(
  "gps_trail",
  {
    id: serial().notNull(),
    bookingId: integer().notNull(),
    babysitterId: integer().notNull(),
    latitude: numeric({ precision: 10, scale: 8 }).notNull(),
    longitude: numeric({ precision: 11, scale: 8 }).notNull(),
    heading: numeric({ precision: 5, scale: 2 }),
    accuracy: numeric({ precision: 5, scale: 2 }),
    timestamp: timestamp({ mode: "string" })
      .default(sql`(now())`)
      .notNull(),
  },
  table => [
    index("idx_gps_trail_booking").on(table.bookingId),
    index("idx_gps_trail_timestamp").on(table.timestamp),
    primaryKey({ columns: [table.id], name: "gps_trail_id" }),
  ]
);

export const payoutQueue = pgTable(
  "payout_queue",
  {
    id: serial().notNull(),
    bookingId: integer().notNull(),
    babysitterId: integer().notNull(),
    amountKes: numeric({ precision: 10, scale: 2 }),
    currency: varchar({ length: 3 }).default("KES"),
    mpesaPhone: varchar({ length: 15 }),
    payoutMethod: payoutMethodEnum().default("mpesa").notNull(),
    stripeConnectAccountId: varchar({ length: 255 }),
    stripeChargeId: varchar({ length: 255 }),
    providerRef: varchar({ length: 100 }),
    fxRateUsed: numeric({ precision: 10, scale: 6 }),
    status: payoutQueueStatusEnum().default("pending").notNull(),
    processAfter: timestamp({ mode: "string" }),
    retryCount: integer().default(0),
    lastError: text(),
    nextRetryAt: timestamp({ mode: "string" }),
    failureReason: text(),
    createdAt: timestamp({ mode: "string" })
      .default(sql`(now())`)
      .notNull(),
    paidAt: timestamp({ mode: "string" }),
  },
  table => [
    index("idx_payout_booking").on(table.bookingId),
    index("idx_payout_status").on(table.status),
    index("idx_payout_process_after").on(table.processAfter),
    unique("uq_payout_booking").on(table.bookingId),
    primaryKey({ columns: [table.id], name: "payout_queue_id" }),
  ]
);

export const certifications = pgTable(
  "certifications",
  {
    id: serial().notNull(),
    babysitterId: integer().notNull(),
    name: varchar({ length: 255 }).notNull(),
    issuedBy: varchar({ length: 255 }),
    documentUrl: text(),
    documentKey: text(),
    isVerified: boolean().default(false),
    createdAt: timestamp({ mode: "string" })
      .default(sql`(now())`)
      .notNull(),
  },
  table => [primaryKey({ columns: [table.id], name: "certifications_id" })]
);

export const favorites = pgTable(
  "favorites",
  {
    id: serial().notNull(),
    parentId: integer().notNull(),
    babysitterId: integer().notNull(),
    createdAt: timestamp({ mode: "string" })
      .default(sql`(now())`)
      .notNull(),
  },
  table => [primaryKey({ columns: [table.id], name: "favorites_id" })]
);

export const messages = pgTable(
  "messages",
  {
    id: serial().notNull(),
    bookingId: integer().notNull(),
    senderId: integer().notNull(),
    content: text().notNull(),
    isRead: boolean().default(false),
    sentAt: timestamp({ mode: "string" })
      .default(sql`(now())`)
      .notNull(),
  },
  table => [
    index("idx_messages_booking").on(table.bookingId),
    primaryKey({ columns: [table.id], name: "messages_id" }),
  ]
);

export const notifications = pgTable(
  "notifications",
  {
    id: serial().notNull(),
    userId: integer().notNull(),
    type: varchar({ length: 64 }).notNull(),
    title: varchar({ length: 255 }).notNull(),
    message: text().notNull(),
    isRead: boolean().default(false),
    relatedId: integer(),
    createdAt: timestamp({ mode: "string" })
      .default(sql`(now())`)
      .notNull(),
  },
  table => [
    index("idx_notifications_user").on(table.userId),
    primaryKey({ columns: [table.id], name: "notifications_id" }),
  ]
);

export const deviceTokens = pgTable(
  "device_tokens",
  {
    id: serial().notNull(),
    userId: integer().notNull(),
    token: text().notNull(),
    platform: varchar({ length: 20 }).default("web"),
    createdAt: timestamp({ mode: "string" })
      .default(sql`(now())`)
      .notNull(),
    updatedAt: timestamp({ mode: "string" })
      .default(sql`(now())`)
      .notNull(),
  },
  table => [
    index("idx_device_tokens_user").on(table.userId),
    primaryKey({ columns: [table.id], name: "device_tokens_id" }),
  ]
);

export const reviews = pgTable(
  "reviews",
  {
    id: serial().notNull(),
    bookingId: integer().notNull(),
    reviewerId: integer().notNull(),
    revieweeId: integer().notNull(),
    rating: integer().notNull(),
    comment: text(),
    isPublic: boolean().default(true),
    createdAt: timestamp({ mode: "string" })
      .default(sql`(now())`)
      .notNull(),
  },
  table => [
    index("idx_reviews_booking").on(table.bookingId),
    index("idx_reviews_reviewee").on(table.revieweeId),
    primaryKey({ columns: [table.id], name: "reviews_id" }),
  ]
);

export const platformReviews = pgTable(
  "platform_reviews",
  {
    id: serial().notNull(),
    reviewerId: integer().notNull(),
    rating: integer().notNull(),
    comment: text(),
    createdAt: timestamp({ mode: "string" })
      .default(sql`(now())`)
      .notNull(),
    updatedAt: timestamp({ mode: "string" })
      .default(sql`(now())`)
      .notNull(),
  },
  table => [
    primaryKey({ columns: [table.id], name: "platform_reviews_id" }),
    unique("idx_platform_reviews_reviewer").on(table.reviewerId),
  ]
);

export const supportTickets = pgTable(
  "support_tickets",
  {
    id: serial().notNull(),
    userId: integer().notNull(),
    subject: varchar({ length: 255 }).notNull(),
    description: text().notNull(),
    status: supportTicketStatusEnum().default("open"),
    adminResponse: text(),
    imageKey: text(),
    imageUrl: text(),
    createdAt: timestamp({ mode: "string" })
      .default(sql`(now())`)
      .notNull(),
    updatedAt: timestamp({ mode: "string" })
      .default(sql`(now())`)
      .notNull(),
  },
  table => [primaryKey({ columns: [table.id], name: "support_tickets_id" })]
);

export const ticketMessages = pgTable(
  "ticket_messages",
  {
    id: serial().notNull(),
    ticketId: integer().notNull(),
    senderId: integer().notNull(),
    senderRole: varchar({ length: 20 }).notNull(),
    content: text().notNull(),
    isRead: boolean().default(false),
    createdAt: timestamp({ mode: "string" })
      .default(sql`(now())`)
      .notNull(),
  },
  table => [
    index("idx_ticket_messages_ticket").on(table.ticketId),
    primaryKey({ columns: [table.id], name: "ticket_messages_id" }),
  ]
);

export const users = pgTable(
  "users",
  {
    id: serial().notNull(),
    openId: varchar({ length: 64 }).notNull(),
    name: text(),
    email: varchar({ length: 320 }),
    loginMethod: varchar({ length: 64 }),
    role: userRoleEnum().default("user").notNull(),
    createdAt: timestamp({ mode: "string" })
      .default(sql`(now())`)
      .notNull(),
    updatedAt: timestamp({ mode: "string" })
      .default(sql`(now())`)
      .notNull(),
    lastSignedIn: timestamp({ mode: "string" })
      .default(sql`(now())`)
      .notNull(),
    appRole: appRoleEnum().default("parent"),
    phone: varchar({ length: 30 }),
    profilePhotoUrl: text(),
    profilePhotoKey: text(),
    isEmailVerified: boolean().default(false),
    address: text(),
    city: varchar({ length: 100 }),
    zipCode: varchar({ length: 20 }),
    numberOfChildren: integer(),
    childrenAges: text(),
    onboardingCompleted: boolean().default(false),
    isSuspended: boolean().default(false),
    deletedAt: timestamp({ mode: "string" }),
    consecutiveCancellations: integer().default(0),
    suspendedUntil: timestamp({ mode: "string" }),
    passwordHash: text(),
    verificationToken: varchar({ length: 255 }),
    verificationTokenExpires: timestamp({ mode: "string" }),
    resetToken: varchar({ length: 255 }),
    resetTokenExpires: timestamp({ mode: "string" }),
    locationLat: numeric({ precision: 10, scale: 8 }),
    locationLng: numeric({ precision: 11, scale: 8 }),
    pendingEmail: varchar({ length: 320 }),
    county: varchar({ length: 100 }),
    country: varchar({ length: 100 }).default("US"),
  },
  table => [
    primaryKey({ columns: [table.id], name: "users_id" }),
    unique("users_openId_unique").on(table.openId),
    unique("users_email_unique").on(table.email),
  ]
);

export const newsletterSubscribers = pgTable(
  "newsletter_subscribers",
  {
    id: serial().notNull(),
    email: varchar({ length: 320 }).notNull(),
    subscribedAt: timestamp({ mode: "string" })
      .default(sql`(now())`)
      .notNull(),
    unsubscribedAt: timestamp({ mode: "string" }),
  },
  table => [
    primaryKey({ columns: [table.id], name: "newsletter_subscribers_id" }),
    unique("uq_newsletter_subscribers_email").on(table.email),
  ]
);

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;
export type InsertUser = typeof users.$inferInsert;
export type Booking = typeof bookings.$inferSelect;
export type NewBooking = typeof bookings.$inferInsert;
export type BookingType = "hourly" | "daily" | "monthly";
export type BabysitterProfile = typeof babysitterProfiles.$inferSelect;
export type NewBabysitterProfile = typeof babysitterProfiles.$inferInsert;
export type SupportTicket = typeof supportTickets.$inferSelect;
export type NewSupportTicket = typeof supportTickets.$inferInsert;
export type PlatformReview = typeof platformReviews.$inferSelect;
export type NewPlatformReview = typeof platformReviews.$inferInsert;
export type SessionEvent = typeof sessionEvents.$inferSelect;
export type NewSessionEvent = typeof sessionEvents.$inferInsert;
export type SessionEventType =
  | "session_start"
  | "session_end"
  | "emergency_alert";
export type PayoutQueue = typeof payoutQueue.$inferSelect;
export type NewPayoutQueue = typeof payoutQueue.$inferInsert;
export type NewsletterSubscriber = typeof newsletterSubscribers.$inferSelect;
export type NewNewsletterSubscriber = typeof newsletterSubscribers.$inferInsert;
