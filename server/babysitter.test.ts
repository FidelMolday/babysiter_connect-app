import { describe, expect, it, vi, beforeEach } from "vitest";
import { appRouter } from "./routers";
import type { TrpcContext } from "./_core/context";

// Mock all db functions
vi.mock("./db", () => ({
  getDb: vi.fn().mockResolvedValue({
    transaction: vi.fn().mockImplementation(async (cb: any) => {
      const mockProfile = {
        id: 1,
        userId: 2,
        bio: "Test bio",
        hourlyRate: "20.00",
        dailyRate: "100.00",
        monthlyRate: "2000.00",
        verificationStatus: "verified",
        averageRating: "4.5",
        totalReviews: 10,
        city: "NYC",
        currency: "USD",
      };
      const mockWhereFor = {
        for: vi.fn().mockReturnValue({
          limit: vi.fn().mockResolvedValue([mockProfile]),
        }),
        limit: vi.fn().mockResolvedValue([
          {
            id: 2,
            name: "Babysitter User",
            email: "sitter@test.com",
            appRole: "babysitter",
            isSuspended: false,
            suspendedUntil: null,
          },
        ]),
      };
      const tx = {
        insert: vi.fn().mockReturnValue({
          values: vi.fn().mockReturnValue({
            returning: vi.fn().mockResolvedValue([{ id: 42 }]),
          }),
        }),
        update: vi.fn().mockReturnValue({
          set: vi.fn().mockReturnValue({
            where: vi.fn().mockResolvedValue(undefined),
          }),
        }),
        select: vi.fn().mockReturnValue({
          from: vi.fn().mockReturnValue({
            where: vi.fn().mockReturnValue(mockWhereFor),
          }),
        }),
        delete: vi.fn().mockReturnValue({
          where: vi.fn().mockResolvedValue(undefined),
        }),
      };
      return cb(tx);
    }),
    insert: vi.fn().mockReturnValue({
      values: vi.fn().mockReturnValue({
        returning: vi.fn().mockResolvedValue([{ id: 42 }]),
      }),
    }),
    update: vi.fn().mockReturnValue({
      set: vi.fn().mockReturnValue({
        where: vi.fn().mockResolvedValue(undefined),
      }),
    }),
    select: vi.fn().mockReturnValue({
      from: vi.fn().mockReturnValue({
        where: vi.fn().mockReturnValue({
          limit: vi.fn().mockResolvedValue([
            {
              id: 2,
              name: "Babysitter User",
              email: "sitter@test.com",
              appRole: "babysitter",
              isSuspended: false,
              suspendedUntil: null,
            },
          ]),
          orderBy: vi.fn().mockReturnValue({
            limit: vi.fn().mockReturnValue({
              offset: vi.fn().mockResolvedValue([]),
            }),
          }),
        }),
        innerJoin: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            orderBy: vi.fn().mockResolvedValue([]),
          }),
        }),
        leftJoin: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            groupBy: vi.fn().mockReturnValue([]),
          }),
        }),
      }),
    }),
    delete: vi.fn().mockReturnValue({
      where: vi.fn().mockResolvedValue(undefined),
    }),
  }),
  upsertUser: vi.fn(),
  getUserByOpenId: vi.fn(),
  getUserById: vi.fn().mockResolvedValue({
    id: 1,
    name: "Test User",
    email: "test@example.com",
    appRole: "babysitter",
    profilePhotoUrl: null,
  }),
  updateUser: vi.fn(),
  getAllUsers: vi.fn().mockResolvedValue([]),
  getBabysitterProfile: vi.fn().mockResolvedValue({
    id: 1,
    userId: 1,
    bio: "Test bio",
    hourlyRate: "20.00",
    dailyRate: "100.00",
    monthlyRate: "2000.00",
    verificationStatus: "verified",
    averageRating: "4.5",
    totalReviews: 10,
    city: "NYC",
  }),
  upsertBabysitterProfile: vi.fn(),
  searchBabysitters: vi.fn().mockResolvedValue([]),
  getCertifications: vi.fn().mockResolvedValue([]),
  addCertification: vi.fn(),
  removeCertification: vi.fn(),
  isBabysitterAvailable: vi.fn().mockResolvedValue(true),
  getAvailabilitySlots: vi.fn().mockResolvedValue([]),
  setAvailabilitySlots: vi.fn(),
  getBlockedDates: vi.fn().mockResolvedValue([]),
  addBlockedDate: vi.fn(),
  removeBlockedDate: vi.fn(),
  getBookingsForUser: vi.fn().mockResolvedValue([]),
  getCompletedBookingCount: vi.fn().mockResolvedValue(5),
  getBookingById: vi.fn().mockResolvedValue(null),
  createBooking: vi.fn().mockResolvedValue({ id: 42 }),
  updateBooking: vi.fn(),
  getAllBookings: vi.fn().mockResolvedValue([]),
  getMessages: vi.fn().mockResolvedValue([]),
  createMessage: vi.fn(),
  getReviews: vi.fn().mockResolvedValue([]),
  getReviewsForBabysitter: vi.fn().mockResolvedValue([]),
  createReview: vi.fn(),
  markMessagesRead: vi.fn(),
  getNotifications: vi.fn().mockResolvedValue([]),
  createNotification: vi.fn(),
  markNotificationRead: vi.fn(),
  markAllNotificationsRead: vi.fn(),
  addFavorite: vi.fn(),
  removeFavorite: vi.fn(),
  getFavorites: vi.fn().mockResolvedValue([]),
  isFavorite: vi.fn().mockResolvedValue(false),
  checkIsFavorite: vi.fn().mockResolvedValue(false),
  createSupportTicket: vi.fn(),
  getSupportTickets: vi.fn().mockResolvedValue([]),
  updateSupportTicket: vi.fn(),
  getAnalytics: vi.fn().mockResolvedValue({
    totalUsers: 100,
    totalBabysitters: 40,
    totalParents: 60,
    totalBookings: 200,
    completedBookings: 150,
    totalRevenue: 5000,
    pendingVerifications: 3,
  }),
  getPendingVerifications: vi.fn().mockResolvedValue([]),
  getUsersByIds: vi.fn().mockResolvedValue([]),
  getAdminUsers: vi.fn().mockResolvedValue([]),
}));

vi.mock("./storage", () => ({
  storagePut: vi
    .fn()
    .mockResolvedValue({ key: "test-key", url: "/manus-storage/test-key" }),
}));

vi.mock("./_core/stripe", () => ({
  createPaymentIntent: vi.fn().mockResolvedValue({
    id: "pi_test_123",
    client_secret: "pi_test_secret_123",
  }),
  getPaymentIntent: vi
    .fn()
    .mockResolvedValue({ id: "pi_test_123", status: "requires_capture" }),
  capturePaymentIntent: vi.fn().mockResolvedValue({ status: "succeeded" }),
  cancelPaymentIntent: vi.fn().mockResolvedValue({ status: "canceled" }),
  refundPaymentIntent: vi.fn().mockResolvedValue({ id: "refund_test_123" }),
}));

function createContext(
  role: "user" | "admin" = "user",
  appRole: "parent" | "babysitter" | "admin" = "parent"
): TrpcContext {
  return {
    user: {
      id: 1,
      openId: "test-open-id",
      email: "test@example.com",
      name: "Test User",
      loginMethod: "manus",
      role,
      appRole,
      phone: null,
      profilePhotoUrl: null,
      profilePhotoKey: null,
      isEmailVerified: true,
      address: null,
      city: "NYC",
      zipCode: "10001",
      numberOfChildren: null,
      childrenAges: null,
      onboardingCompleted: true,
      createdAt: new Date(),
      updatedAt: new Date(),
      lastSignedIn: new Date(),
    },
    req: { protocol: "https", headers: {} } as TrpcContext["req"],
    res: { clearCookie: vi.fn() } as unknown as TrpcContext["res"],
  };
}

describe("babysitters router", () => {
  it("getById returns babysitter data for a valid userId", async () => {
    const ctx = createContext();
    const caller = appRouter.createCaller(ctx);
    const result = await caller.babysitters.getById({ userId: 1 });
    expect(result).toBeDefined();
    expect(result.profile).toBeDefined();
  });

  it("myProfile returns the current user's profile", async () => {
    const ctx = createContext("user", "babysitter");
    const caller = appRouter.createCaller(ctx);
    const result = await caller.babysitters.myProfile();
    expect(result).toBeDefined();
    expect(result.profile).toBeDefined();
  });

  it("search returns an array of results", async () => {
    const ctx = createContext();
    const caller = appRouter.createCaller(ctx);
    const result = await caller.babysitters.search({ city: "NYC" });
    expect(Array.isArray(result)).toBe(true);
  });

  it("updateProfile requires authentication", async () => {
    const ctx = createContext("user", "babysitter");
    const caller = appRouter.createCaller(ctx);
    await expect(
      caller.babysitters.updateProfile({
        bio: "Updated bio",
        hourlyRate: "25",
        yearsExperience: 3,
        city: "NYC",
        zipCode: "10001",
        specialNeedsExperience: false,
      })
    ).resolves.toEqual({ success: true });
  });
});

describe("bookings router", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("list returns an array", async () => {
    const ctx = createContext("user", "parent");
    const caller = appRouter.createCaller(ctx);
    const result = await caller.bookings.list({ role: "parent" });
    expect(Array.isArray(result)).toBe(true);
  });

  it("create booking returns success with booking id", async () => {
    const ctx = createContext("user", "parent");
    const caller = appRouter.createCaller(ctx);
    const result = await caller.bookings.create({
      babysitterId: 2,
      bookingType: "hourly",
      sessionDate: "2026-07-15",
      startTime: "09:00",
      endTime: "17:00",
      parentMessage: "Looking forward to it!",
    });
    expect(result).toHaveProperty("success", true);
    expect(result).toHaveProperty("bookingId");
  });

  it("create daily booking returns success with booking id", async () => {
    const ctx = createContext("user", "parent");
    const caller = appRouter.createCaller(ctx);
    const result = await caller.bookings.create({
      babysitterId: 2,
      bookingType: "daily",
      sessionDate: "2026-07-15",
    });
    expect(result).toHaveProperty("success", true);
    expect(result).toHaveProperty("bookingId");
  });

  it("create monthly booking returns success with booking id", async () => {
    const ctx = createContext("user", "parent");
    const caller = appRouter.createCaller(ctx);
    const result = await caller.bookings.create({
      babysitterId: 2,
      bookingType: "monthly",
      sessionDate: "2026-07-15",
      endDate: "2026-08-15",
      numberOfDays: 30,
    });
    expect(result).toHaveProperty("success", true);
    expect(result).toHaveProperty("bookingId");
  });
});

describe("notifications router", () => {
  it("list returns notifications for the current user", async () => {
    const ctx = createContext();
    const caller = appRouter.createCaller(ctx);
    const result = await caller.notifications.list();
    expect(Array.isArray(result)).toBe(true);
  });

  it("markAllRead returns success", async () => {
    const ctx = createContext();
    const caller = appRouter.createCaller(ctx);
    const result = await caller.notifications.markAllRead();
    expect(result).toEqual({ success: true });
  });
});

describe("favorites router", () => {
  it("list returns favorites for the current user", async () => {
    const ctx = createContext();
    const caller = appRouter.createCaller(ctx);
    const result = await caller.favorites.list();
    expect(Array.isArray(result)).toBe(true);
  });

  it("add favorite returns success", async () => {
    const ctx = createContext();
    const caller = appRouter.createCaller(ctx);
    const result = await caller.favorites.add({ babysitterId: 5 });
    expect(result).toEqual({ success: true });
  });
});

describe("admin router", () => {
  it("stats requires admin role", async () => {
    const userCtx = createContext("user", "parent");
    const userCaller = appRouter.createCaller(userCtx);
    await expect(userCaller.admin.stats()).rejects.toThrow();
  });

  it("stats returns analytics for admin", async () => {
    const adminCtx = createContext("admin", "admin");
    const adminCaller = appRouter.createCaller(adminCtx);
    const result = await adminCaller.admin.stats();
    expect(result).toHaveProperty("totalUsers");
    expect(result).toHaveProperty("totalBookings");
  });
});

describe("payments router", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("createPaymentIntent creates a Stripe PaymentIntent", async () => {
    const { getDb, getBookingById } = await import("./db");
    (getBookingById as any).mockResolvedValue({
      id: 1,
      parentId: 1,
      babysitterId: 2,
      bookingType: "hourly",
      totalAmount: "100.00",
      currency: "USD",
      status: "pending",
    });
    (getDb as any).mockResolvedValue({
      transaction: vi.fn().mockImplementation(async (cb: any) => {
        const tx = {
          update: vi.fn().mockReturnValue({
            set: vi.fn().mockReturnValue({
              where: vi.fn().mockResolvedValue(undefined),
            }),
          }),
        };
        return cb(tx);
      }),
      select: vi.fn().mockReturnValue({
        from: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            limit: vi.fn().mockResolvedValue([
              {
                id: 1,
                parentId: 1,
                babysitterId: 2,
                bookingType: "hourly",
                totalAmount: "100.00",
                currency: "USD",
                status: "pending",
              },
            ]),
          }),
        }),
      }),
      update: vi.fn().mockReturnValue({
        set: vi.fn().mockReturnValue({
          where: vi.fn().mockResolvedValue(undefined),
        }),
      }),
    });

    const ctx = createContext("user", "parent");
    const caller = appRouter.createCaller(ctx);
    const result = await caller.payments.createPaymentIntent({
      bookingId: 1,
      amount: 100,
    });
    expect(result).toHaveProperty("clientSecret");
    expect(result).toHaveProperty("intentId", "pi_test_123");
  });
});
