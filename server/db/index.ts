export { getDb, closePool } from "./connection";
export {
  upsertUser,
  getUserByOpenId,
  getUserById,
  getUserByEmail,
  createLocalUser,
  updateUser,
  promoteToAdmin,
  getAdminUsers,
  getAllUsers,
  getUsersByIds,
} from "./auth.db";
export {
  getBabysitterProfile,
  getBabysitterProfileById,
  upsertBabysitterProfile,
  getProfileCompleteness,
  searchBabysitters,
  getAvailabilitySlots,
  setAvailabilitySlots,
  getBlockedDates,
  addBlockedDate,
  removeBlockedDate,
  isBabysitterAvailable,
  updateSitterActivity,
  clearSitterActivity,
  computeSitterResponseTime,
  getCertifications,
  addCertification,
  removeCertification,
} from "./babysitters.db";
export {
  createBooking,
  createRecurringChildBookings,
  getBookingById,
  getBookingsForUser,
  updateBooking,
  getAllBookings,
  getCompletedBookingCount,
  getActiveSessionForBabysitter,
  getActiveSessionForParent,
  getSessionsAwaitingCheckIn,
  getCompletedSessionsForUser,
  createSessionEvent,
  getSessionEvents,
  getAllSessionEvents,
  insertGpsPoint,
  insertGpsPoints,
  getGpsTrail,
} from "./bookings.db";
export { getMessages, createMessage, markMessagesRead } from "./messages.db";
export {
  createReview,
  getReviewsForBabysitter,
  upsertPlatformReview,
  getPlatformReviewByReviewer,
  getPlatformReviews,
  getPublicStats,
  updateBabysitterRating,
} from "./reviews.db";
export {
  createNotification,
  createNotifications,
  getNotifications,
  markNotificationRead,
  markAllNotificationsRead,
  upsertDeviceToken,
  getDeviceTokens,
  getNotificationByType,
} from "./notifications.db";
export {
  subscribeToNewsletter,
  unsubscribeFromNewsletter,
  getNewsletterSubscribers,
} from "./newsletter.db";
export { addFavorite, removeFavorite, getFavorites, isFavorite } from "./favorites.db";
export {
  createPayoutQueueEntry,
  updatePayoutQueue,
  getPayoutQueueByBookingId,
  getPayoutQueueById,
  getPayoutQueueByStatus,
  getAllPayoutQueue,
  getDuePayoutQueueEntries,
  updateBookingPayoutStatus,
} from "./payments.db";
export {
  createSupportTicket,
  getSupportTickets,
  getSupportTicketById,
  updateSupportTicket,
  getTicketMessages,
  createTicketMessage,
  markTicketMessagesRead,
} from "./support.db";
export { getAnalytics, getPendingVerifications } from "./analytics.db";
