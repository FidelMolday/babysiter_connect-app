import { systemRouter } from "../_core/systemRouter";
import { router } from "../_core/trpc";
import { authRouter } from "./auth.router";
import { babysittersRouter } from "./babysitters.router";
import { bookingsRouter } from "./bookings.router";
import { messagesRouter } from "./messages.router";
import { reviewsRouter } from "./reviews.router";
import { notificationsRouter } from "./notifications.router";
import { favoritesRouter } from "./favorites.router";
import { supportRouter } from "./support.router";
import { adminRouter } from "./admin.router";
import { paymentsRouter } from "./payments.router";
import { mapsRouter } from "./maps.router";
import { publicStatsProc } from "./publicStats.router";
import { newsletterRouter } from "./newsletter.router";
import { aiRouter } from "./ai.router";

export const appRouter = router({
  system: systemRouter,
  auth: authRouter,
  babysitters: babysittersRouter,
  bookings: bookingsRouter,
  messages: messagesRouter,
  reviews: reviewsRouter,
  notifications: notificationsRouter,
  favorites: favoritesRouter,
  support: supportRouter,
  admin: adminRouter,
  payments: paymentsRouter,
  maps: mapsRouter,
  publicStats: publicStatsProc,
  newsletter: newsletterRouter,
  ai: aiRouter,
});

export type AppRouter = typeof appRouter;
