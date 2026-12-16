CREATE TYPE "public"."app_role" AS ENUM('parent', 'babysitter', 'admin');--> statement-breakpoint
CREATE TYPE "public"."background_check_status" AS ENUM('not_started', 'pending', 'clear', 'consider', 'suspended');--> statement-breakpoint
CREATE TYPE "public"."booking_payout_status" AS ENUM('none', 'queued', 'processing', 'completed', 'failed');--> statement-breakpoint
CREATE TYPE "public"."booking_status" AS ENUM('pending', 'confirmed', 'completed', 'cancelled', 'disputed', 'refunded');--> statement-breakpoint
CREATE TYPE "public"."booking_type" AS ENUM('hourly', 'daily', 'monthly');--> statement-breakpoint
CREATE TYPE "public"."cancelled_by" AS ENUM('parent', 'babysitter', 'system', 'admin');--> statement-breakpoint
CREATE TYPE "public"."event_type" AS ENUM('session_start', 'session_end', 'emergency_alert');--> statement-breakpoint
CREATE TYPE "public"."payout_method" AS ENUM('mpesa', 'stripe');--> statement-breakpoint
CREATE TYPE "public"."payout_queue_status" AS ENUM('pending', 'processing', 'completed', 'failed', 'cancelled');--> statement-breakpoint
CREATE TYPE "public"."repeat_frequency" AS ENUM('none', 'weekly', 'biweekly', 'monthly');--> statement-breakpoint
CREATE TYPE "public"."resolution" AS ENUM('refunded', 'payout_released');--> statement-breakpoint
CREATE TYPE "public"."session_status" AS ENUM('scheduled', 'active', 'completed');--> statement-breakpoint
CREATE TYPE "public"."support_ticket_status" AS ENUM('open', 'in_progress', 'resolved', 'closed');--> statement-breakpoint
CREATE TYPE "public"."user_role" AS ENUM('user', 'admin');--> statement-breakpoint
CREATE TYPE "public"."verification_confidence" AS ENUM('low', 'medium', 'high');--> statement-breakpoint
CREATE TYPE "public"."verification_status" AS ENUM('not_submitted', 'pending', 'verified', 'rejected', 'suspended');--> statement-breakpoint
CREATE TABLE "availability_slots" (
	"id" serial NOT NULL,
	"babysitterId" integer NOT NULL,
	"dayOfWeek" integer,
	"specificDate" date,
	"startTime" time NOT NULL,
	"endTime" time NOT NULL,
	"isRecurring" boolean DEFAULT true,
	"createdAt" timestamp DEFAULT (now()) NOT NULL,
	CONSTRAINT "availability_slots_id" PRIMARY KEY("id")
);
--> statement-breakpoint
CREATE TABLE "babysitter_profiles" (
	"id" serial NOT NULL,
	"userId" integer NOT NULL,
	"bio" text,
	"hourlyRate" numeric(8, 2),
	"dailyRate" numeric(8, 2),
	"monthlyRate" numeric(8, 2),
	"yearsExperience" integer,
	"locationLat" numeric(10, 8),
	"locationLng" numeric(11, 8),
	"city" varchar(100),
	"zipCode" varchar(20),
	"address" text,
	"languages" text,
	"certifications" text,
	"specialNeedsExperience" boolean DEFAULT false,
	"servicesOffered" text,
	"verificationStatus" "verification_status" DEFAULT 'not_submitted',
	"backgroundCheckStatus" "background_check_status" DEFAULT 'not_started',
	"idDocumentUrl" text,
	"idDocumentKey" text,
	"averageRating" numeric(3, 2) DEFAULT '0.00',
	"totalReviews" integer DEFAULT 0,
	"responseRate" integer DEFAULT 100,
	"stripeConnectAccountId" text,
	"stripeConnectOnboarded" boolean DEFAULT false,
	"createdAt" timestamp DEFAULT (now()) NOT NULL,
	"updatedAt" timestamp DEFAULT (now()) NOT NULL,
	"selfieWithIdUrl" text,
	"selfieWithIdKey" text,
	"proofOfAddressUrl" text,
	"proofOfAddressKey" text,
	"verificationSubmittedAt" timestamp,
	"verificationReviewedAt" timestamp,
	"adminNote" text,
	"liveSelfieUrl" text,
	"liveSelfieKey" text,
	"faceMatchScore" numeric(3, 2),
	"livenessScore" numeric(3, 2),
	"verificationConfidence" "verification_confidence",
	"currency" varchar(3) DEFAULT 'USD',
	"county" varchar(100),
	"country" varchar(100) DEFAULT 'US',
	"payoutMethod" varchar(20) DEFAULT 'stripe_connect',
	"payoutDetails" text,
	"isFeatured" boolean DEFAULT false,
	"mpesaPhone" varchar(15),
	"mpesaVerified" boolean DEFAULT false,
	"mpesaVerifiedAt" timestamp,
	"mpesaVerificationRef" varchar(100),
	"lastActiveAt" timestamp,
	"averageResponseMinutes" integer DEFAULT 0,
	"dateOfBirth" date,
	CONSTRAINT "babysitter_profiles_id" PRIMARY KEY("id")
);
--> statement-breakpoint
CREATE TABLE "blocked_dates" (
	"id" serial NOT NULL,
	"babysitterId" integer NOT NULL,
	"blockedDate" date NOT NULL,
	"reason" text,
	"createdAt" timestamp DEFAULT (now()) NOT NULL,
	CONSTRAINT "blocked_dates_id" PRIMARY KEY("id")
);
--> statement-breakpoint
CREATE TABLE "bookings" (
	"id" serial NOT NULL,
	"parentId" integer NOT NULL,
	"babysitterId" integer NOT NULL,
	"sessionDate" date NOT NULL,
	"bookingType" "booking_type" DEFAULT 'hourly' NOT NULL,
	"endDate" date,
	"startTime" time,
	"endTime" time,
	"totalHours" numeric(4, 2),
	"numberOfDays" integer,
	"grossAmount" numeric(8, 2),
	"platformFee" numeric(8, 2),
	"totalAmount" numeric(8, 2),
	"babysitterPayout" numeric(8, 2),
	"status" "booking_status" DEFAULT 'pending',
	"parentMessage" text,
	"cancellationReason" text,
	"cancelledBy" "cancelled_by",
	"stripePaymentIntentId" text,
	"stripeCustomerId" text,
	"payoutReleasedAt" timestamp,
	"acceptDeadline" timestamp,
	"reviewedByParent" boolean DEFAULT false,
	"reviewedByBabysitter" boolean DEFAULT false,
	"createdAt" timestamp DEFAULT (now()) NOT NULL,
	"updatedAt" timestamp DEFAULT (now()) NOT NULL,
	"completedAt" timestamp,
	"currency" varchar(3) DEFAULT 'USD',
	"reminderSent" boolean DEFAULT false,
	"pinCode" varchar(255),
	"sessionStatus" "session_status" DEFAULT 'scheduled',
	"checkedInAt" timestamp,
	"checkedOutAt" timestamp,
	"startLatitude" numeric(10, 8),
	"startLongitude" numeric(11, 8),
	"endLatitude" numeric(10, 8),
	"endLongitude" numeric(11, 8),
	"durationMinutes" integer,
	"locationConfirmed" boolean DEFAULT false,
	"failedPinAttempts" integer DEFAULT 0,
	"lockedUntil" timestamp,
	"resolvedById" integer,
	"resolvedAt" timestamp,
	"resolution" "resolution",
	"isEmergency" boolean DEFAULT false,
	"agreedToCancellationPolicy" timestamp,
	"payoutStatus" "booking_payout_status" DEFAULT 'none' NOT NULL,
	"enRouteAt" timestamp,
	"arrivedAt" timestamp,
	"estimatedMinutes" integer,
	"repeatFrequency" "repeat_frequency" DEFAULT 'none' NOT NULL,
	"repeatInterval" integer DEFAULT 1,
	"repeatEndDate" date,
	"parentBookingId" integer,
	CONSTRAINT "bookings_id" PRIMARY KEY("id")
);
--> statement-breakpoint
CREATE TABLE "certifications" (
	"id" serial NOT NULL,
	"babysitterId" integer NOT NULL,
	"name" varchar(255) NOT NULL,
	"issuedBy" varchar(255),
	"documentUrl" text,
	"documentKey" text,
	"isVerified" boolean DEFAULT false,
	"createdAt" timestamp DEFAULT (now()) NOT NULL,
	CONSTRAINT "certifications_id" PRIMARY KEY("id")
);
--> statement-breakpoint
CREATE TABLE "device_tokens" (
	"id" serial NOT NULL,
	"userId" integer NOT NULL,
	"token" text NOT NULL,
	"platform" varchar(20) DEFAULT 'web',
	"createdAt" timestamp DEFAULT (now()) NOT NULL,
	"updatedAt" timestamp DEFAULT (now()) NOT NULL,
	CONSTRAINT "device_tokens_id" PRIMARY KEY("id")
);
--> statement-breakpoint
CREATE TABLE "favorites" (
	"id" serial NOT NULL,
	"parentId" integer NOT NULL,
	"babysitterId" integer NOT NULL,
	"createdAt" timestamp DEFAULT (now()) NOT NULL,
	CONSTRAINT "favorites_id" PRIMARY KEY("id")
);
--> statement-breakpoint
CREATE TABLE "gps_trail" (
	"id" serial NOT NULL,
	"bookingId" integer NOT NULL,
	"babysitterId" integer NOT NULL,
	"latitude" numeric(10, 8) NOT NULL,
	"longitude" numeric(11, 8) NOT NULL,
	"heading" numeric(5, 2),
	"accuracy" numeric(5, 2),
	"timestamp" timestamp DEFAULT (now()) NOT NULL,
	CONSTRAINT "gps_trail_id" PRIMARY KEY("id")
);
--> statement-breakpoint
CREATE TABLE "messages" (
	"id" serial NOT NULL,
	"bookingId" integer NOT NULL,
	"senderId" integer NOT NULL,
	"content" text NOT NULL,
	"isRead" boolean DEFAULT false,
	"sentAt" timestamp DEFAULT (now()) NOT NULL,
	CONSTRAINT "messages_id" PRIMARY KEY("id")
);
--> statement-breakpoint
CREATE TABLE "newsletter_subscribers" (
	"id" serial NOT NULL,
	"email" varchar(320) NOT NULL,
	"subscribedAt" timestamp DEFAULT (now()) NOT NULL,
	"unsubscribedAt" timestamp,
	CONSTRAINT "newsletter_subscribers_id" PRIMARY KEY("id"),
	CONSTRAINT "uq_newsletter_subscribers_email" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "notifications" (
	"id" serial NOT NULL,
	"userId" integer NOT NULL,
	"type" varchar(64) NOT NULL,
	"title" varchar(255) NOT NULL,
	"message" text NOT NULL,
	"isRead" boolean DEFAULT false,
	"relatedId" integer,
	"createdAt" timestamp DEFAULT (now()) NOT NULL,
	CONSTRAINT "notifications_id" PRIMARY KEY("id")
);
--> statement-breakpoint
CREATE TABLE "payout_queue" (
	"id" serial NOT NULL,
	"bookingId" integer NOT NULL,
	"babysitterId" integer NOT NULL,
	"amountKes" numeric(10, 2),
	"currency" varchar(3) DEFAULT 'KES',
	"mpesaPhone" varchar(15),
	"payoutMethod" "payout_method" DEFAULT 'mpesa' NOT NULL,
	"stripeConnectAccountId" varchar(255),
	"stripeChargeId" varchar(255),
	"providerRef" varchar(100),
	"fxRateUsed" numeric(10, 6),
	"status" "payout_queue_status" DEFAULT 'pending' NOT NULL,
	"processAfter" timestamp,
	"retryCount" integer DEFAULT 0,
	"lastError" text,
	"nextRetryAt" timestamp,
	"failureReason" text,
	"createdAt" timestamp DEFAULT (now()) NOT NULL,
	"paidAt" timestamp,
	CONSTRAINT "payout_queue_id" PRIMARY KEY("id"),
	CONSTRAINT "uq_payout_booking" UNIQUE("bookingId")
);
--> statement-breakpoint
CREATE TABLE "platform_reviews" (
	"id" serial NOT NULL,
	"reviewerId" integer NOT NULL,
	"rating" integer NOT NULL,
	"comment" text,
	"createdAt" timestamp DEFAULT (now()) NOT NULL,
	"updatedAt" timestamp DEFAULT (now()) NOT NULL,
	CONSTRAINT "platform_reviews_id" PRIMARY KEY("id"),
	CONSTRAINT "idx_platform_reviews_reviewer" UNIQUE("reviewerId")
);
--> statement-breakpoint
CREATE TABLE "reviews" (
	"id" serial NOT NULL,
	"bookingId" integer NOT NULL,
	"reviewerId" integer NOT NULL,
	"revieweeId" integer NOT NULL,
	"rating" integer NOT NULL,
	"comment" text,
	"isPublic" boolean DEFAULT true,
	"createdAt" timestamp DEFAULT (now()) NOT NULL,
	CONSTRAINT "reviews_id" PRIMARY KEY("id")
);
--> statement-breakpoint
CREATE TABLE "session_events" (
	"id" serial NOT NULL,
	"bookingId" integer NOT NULL,
	"babysitterId" integer NOT NULL,
	"parentId" integer NOT NULL,
	"eventType" "event_type" NOT NULL,
	"timestamp" timestamp DEFAULT (now()) NOT NULL,
	"latitude" numeric(10, 8),
	"longitude" numeric(11, 8),
	"gpsAvailable" boolean DEFAULT true,
	"notes" text,
	CONSTRAINT "session_events_id" PRIMARY KEY("id")
);
--> statement-breakpoint
CREATE TABLE "support_tickets" (
	"id" serial NOT NULL,
	"userId" integer NOT NULL,
	"subject" varchar(255) NOT NULL,
	"description" text NOT NULL,
	"status" "support_ticket_status" DEFAULT 'open',
	"adminResponse" text,
	"imageKey" text,
	"imageUrl" text,
	"createdAt" timestamp DEFAULT (now()) NOT NULL,
	"updatedAt" timestamp DEFAULT (now()) NOT NULL,
	CONSTRAINT "support_tickets_id" PRIMARY KEY("id")
);
--> statement-breakpoint
CREATE TABLE "ticket_messages" (
	"id" serial NOT NULL,
	"ticketId" integer NOT NULL,
	"senderId" integer NOT NULL,
	"senderRole" varchar(20) NOT NULL,
	"content" text NOT NULL,
	"isRead" boolean DEFAULT false,
	"createdAt" timestamp DEFAULT (now()) NOT NULL,
	CONSTRAINT "ticket_messages_id" PRIMARY KEY("id")
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" serial NOT NULL,
	"openId" varchar(64) NOT NULL,
	"name" text,
	"email" varchar(320),
	"loginMethod" varchar(64),
	"role" "user_role" DEFAULT 'user' NOT NULL,
	"createdAt" timestamp DEFAULT (now()) NOT NULL,
	"updatedAt" timestamp DEFAULT (now()) NOT NULL,
	"lastSignedIn" timestamp DEFAULT (now()) NOT NULL,
	"appRole" "app_role" DEFAULT 'parent',
	"phone" varchar(30),
	"profilePhotoUrl" text,
	"profilePhotoKey" text,
	"isEmailVerified" boolean DEFAULT false,
	"address" text,
	"city" varchar(100),
	"zipCode" varchar(20),
	"numberOfChildren" integer,
	"childrenAges" text,
	"onboardingCompleted" boolean DEFAULT false,
	"isSuspended" boolean DEFAULT false,
	"consecutiveCancellations" integer DEFAULT 0,
	"suspendedUntil" timestamp,
	"passwordHash" text,
	"verificationToken" varchar(255),
	"verificationTokenExpires" timestamp,
	"resetToken" varchar(255),
	"resetTokenExpires" timestamp,
	"locationLat" numeric(10, 8),
	"locationLng" numeric(11, 8),
	"pendingEmail" varchar(320),
	"county" varchar(100),
	"country" varchar(100) DEFAULT 'US',
	CONSTRAINT "users_id" PRIMARY KEY("id"),
	CONSTRAINT "users_openId_unique" UNIQUE("openId"),
	CONSTRAINT "users_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE INDEX "idx_availability_babysitter" ON "availability_slots" USING btree ("babysitterId");--> statement-breakpoint
CREATE INDEX "idx_blocked_babysitter" ON "blocked_dates" USING btree ("babysitterId");--> statement-breakpoint
CREATE INDEX "idx_blocked_date" ON "blocked_dates" USING btree ("blockedDate");--> statement-breakpoint
CREATE INDEX "idx_bookings_parent" ON "bookings" USING btree ("parentId");--> statement-breakpoint
CREATE INDEX "idx_bookings_babysitter" ON "bookings" USING btree ("babysitterId");--> statement-breakpoint
CREATE INDEX "idx_bookings_status" ON "bookings" USING btree ("status");--> statement-breakpoint
CREATE INDEX "idx_bookings_session_status" ON "bookings" USING btree ("sessionStatus");--> statement-breakpoint
CREATE INDEX "idx_bookings_completed_at" ON "bookings" USING btree ("completedAt");--> statement-breakpoint
CREATE INDEX "idx_bookings_unique_slot" ON "bookings" USING btree ("babysitterId","sessionDate","startTime");--> statement-breakpoint
CREATE INDEX "idx_bookings_parent_booking" ON "bookings" USING btree ("parentBookingId");--> statement-breakpoint
CREATE INDEX "idx_device_tokens_user" ON "device_tokens" USING btree ("userId");--> statement-breakpoint
CREATE INDEX "idx_gps_trail_booking" ON "gps_trail" USING btree ("bookingId");--> statement-breakpoint
CREATE INDEX "idx_gps_trail_timestamp" ON "gps_trail" USING btree ("timestamp");--> statement-breakpoint
CREATE INDEX "idx_messages_booking" ON "messages" USING btree ("bookingId");--> statement-breakpoint
CREATE INDEX "idx_notifications_user" ON "notifications" USING btree ("userId");--> statement-breakpoint
CREATE INDEX "idx_payout_booking" ON "payout_queue" USING btree ("bookingId");--> statement-breakpoint
CREATE INDEX "idx_payout_status" ON "payout_queue" USING btree ("status");--> statement-breakpoint
CREATE INDEX "idx_payout_process_after" ON "payout_queue" USING btree ("processAfter");--> statement-breakpoint
CREATE INDEX "idx_reviews_booking" ON "reviews" USING btree ("bookingId");--> statement-breakpoint
CREATE INDEX "idx_reviews_reviewee" ON "reviews" USING btree ("revieweeId");--> statement-breakpoint
CREATE INDEX "idx_session_events_booking" ON "session_events" USING btree ("bookingId");--> statement-breakpoint
CREATE INDEX "idx_session_events_type" ON "session_events" USING btree ("eventType");--> statement-breakpoint
CREATE INDEX "idx_ticket_messages_ticket" ON "ticket_messages" USING btree ("ticketId");--> statement-breakpoint
CREATE EXTENSION IF NOT EXISTS postgis;--> statement-breakpoint
CREATE INDEX "idx_babysitter_profiles_location_gist" ON "babysitter_profiles" USING GIST (ST_SetSRID(ST_MakePoint("locationLng", "locationLat"), 4326));--> statement-breakpoint
CREATE INDEX "idx_users_name_fts" ON "users" USING GIN (to_tsvector('simple', "name"));--> statement-breakpoint
CREATE INDEX "idx_babysitter_profiles_city_fts" ON "babysitter_profiles" USING GIN (to_tsvector('simple', "city"));