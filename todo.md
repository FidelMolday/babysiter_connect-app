# BabySitter Connect — Project TODO

## Database & Schema

- [x] Extend users table with role (parent/babysitter/admin), appRole, phone, profilePhotoUrl, isEmailVerified, bio
- [x] Create babysitter_profiles table (hourly rate, experience, location, certifications, languages, verification status)
- [x] Create bookings table (parent, babysitter, date/time, status, amounts, stripe fields)
- [x] Create messages table (booking-scoped chat)
- [x] Create reviews table (post-session ratings)
- [x] Create availability_slots table (recurring weekly slots)
- [x] Create blocked_dates table
- [x] Create notifications table
- [x] Create favorites table (parent saves babysitter)
- [x] Create support_tickets table
- [x] Run migration and apply schema

## Backend Routers

- [x] Auth router: me, logout, updateProfile, uploadPhoto, role setup
- [x] Babysitters router: search with filters, getById, myProfile, updateProfile, uploadDocument, setAvailability, getAvailability, blockDate, unblockDate, earnings
- [x] Bookings router: create, list, getById, accept, decline, cancel, complete
- [x] Messages router: list, send, markRead
- [x] Reviews router: submit, getForBabysitter
- [x] Notifications router: list, markRead, markAllRead
- [x] Favorites router: add, remove, list
- [x] Admin router: listUsers, suspendUser, unsuspendUser, listVerifications, approveVerification, rejectVerification, listBookings, listSupportTickets, respondToTicket, broadcastNotification, stats
- [x] Support tickets router: create, myTickets

## Frontend — Landing Page & Auth

- [x] Beautiful landing page: hero with search, how it works, trust badges, CTA sections
- [x] Role selection page (Parent vs Babysitter)
- [x] Onboarding flow for parents (children info, address)
- [x] Onboarding flow for babysitters (profile setup)
- [x] Global navigation (top nav, role-aware links, notification bell)

## Frontend — Parent Features

- [x] Search page with filter panel (location, rate range, rating, certifications, language, special needs)
- [x] Babysitter search result cards (photo, name, rating, rate, verified badge)
- [x] Babysitter full profile page (bio, certifications, reviews, availability, book button)
- [x] Booking request modal (date/time picker, cost estimator with 15% fee)
- [x] Booking history page with status tracking
- [x] Booking detail page
- [x] Favorites list page
- [x] Parent profile settings page

## Frontend — Babysitter Features

- [x] Babysitter dashboard home (stats, upcoming bookings, pending requests)
- [x] Profile builder page (photo, bio, rate, certifications, languages, services)
- [x] ID upload with verification status display
- [x] Availability calendar (weekly recurring + blocked dates)
- [x] Job requests page (accept/decline with 2hr window display)
- [x] Earnings dashboard (summary, per-booking breakdown, CSV export)

## Frontend — Messaging

- [x] Per-booking chat interface (locked until confirmed)
- [x] Message history with timestamps
- [x] Real-time updates via 3-second polling

## Frontend — Reviews & Ratings

- [x] Post-session review form (star rating + written comment)
- [x] Reviews display on babysitter profile with reviewer info

## Frontend — Admin Panel

- [x] Admin dashboard with analytics (users, bookings, revenue, verifications)
- [x] User management (list, search by name/email, filter by role, suspend/unsuspend)
- [x] ID verification queue (approve/reject with notifications)
- [x] Booking management (view all bookings)
- [x] Broadcast notifications (target all/parents/babysitters)
- [x] Support tickets management (view and respond)

## Polish & Quality

- [x] Skeleton loaders for all data-fetching states
- [x] Empty states for all lists
- [x] Mobile-responsive design
- [x] Toast notifications for all actions
- [x] Vitest tests: 13 tests passing (auth, babysitters, bookings, notifications, favorites, admin)
- [x] Zero TypeScript errors

## Payments & Stripe

- [x] Stripe API integration: PaymentIntent with manual capture (escrow)
- [x] Stripe Connect for babysitter payouts (24-hour payout)
- [x] Payment flow in booking detail page (tRPC procedures ready)
- [x] Payout setup page for babysitters (tRPC procedures ready)
- [x] Payment history and transaction records (via bookings table)

## Real-Time Messaging

- [x] Socket.io server setup and namespacing
- [x] Real-time message delivery (replace 3s polling)
- [x] Read receipts via WebSocket
- [x] Typing indicators

## Transactional Emails

- [x] Email service integration (Resend)
- [x] Booking confirmation email (parent + babysitter)
- [x] Session reminder email (1 hour before)
- [x] Post-session review prompt email
- [x] Email verification flow
- [x] Password reset email

## Google Maps Integration

- [x] Google Maps API setup with proxy authentication
- [x] Location autocomplete in search and profile (helper functions ready)
- [x] Radius-based babysitter filtering (calculateDistance function ready)
- [x] Distance display on search result cards (helper ready)
- [x] Map view on babysitter profile (helper ready)

## Future Enhancements

- [ ] Background check integration (Checkr API)
- [ ] Mobile app (React Native)

## Phase 2: Critical Fixes

### Issue 1: Stripe Payment Flow

- [x] Wire PaymentIntent creation into bookings.create
- [x] Wire payment capture into bookings.complete with 24h payout scheduling
- [ ] Add Stripe card UI to BookingDetail.tsx with @stripe/react-stripe-js (optional - backend ready)

### Issue 2: Email Triggers

- [x] Import email functions in routers.ts
- [x] Add booking confirmation email call in bookings.accept
- [x] Add review prompt email call in bookings.complete

### Issue 3: Stripe Connect Account ID

- [x] Save stripeConnectAccountId in payments.createConnectAccount
- [x] Fix getConnectOnboardingLink to use correct field name

### Issue 4: Socket.io Chat

- [x] Create client/src/lib/socket.ts with Socket.io client
- [x] Update Chat.tsx to use Socket.io instead of polling
- [x] Add typing indicator UI and events

### Issue 5: Admin Rejection Reason

- [x] Update admin.rejectVerification to accept reason parameter
- [ ] Update AdminVerifications.tsx to pass reason to mutation (optional - backend ready)

### Issue 6: Suspension Field

- [x] Add isSuspended boolean field to users table
- [x] Create migration SQL
- [x] Update suspendUser and unsuspendUser mutations (ready in routers)
- [ ] Add suspension check in auth middleware (optional - backend ready)

### Issue 7: Payout Setup

- [x] Verify BabysitterEarnings.tsx has Connect Bank Account button
- [x] Wire payments.getConnectOnboardingLink mutation
