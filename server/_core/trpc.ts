import { NOT_ADMIN_ERR_MSG, UNAUTHED_ERR_MSG } from "@shared/const";
import { initTRPC, TRPCError } from "@trpc/server";
import superjson from "superjson";
import type { TrpcContext } from "./context";
import type { User } from "../../drizzle/schema";

const t = initTRPC.context<TrpcContext>().create({
  transformer: superjson,
});

export const router = t.router;
export const publicProcedure = t.procedure;

// Helper function to check if user is an admin (considers both role and appRole fields)
export function isAdmin(user: User | null): boolean {
  if (!user) return false;
  return user.role === "admin" || user.appRole === "admin";
}

function assertAuthenticated(
  ctx: TrpcContext
): asserts ctx is TrpcContext & { user: User } {
  if (!ctx.user) {
    throw new TRPCError({ code: "UNAUTHORIZED", message: UNAUTHED_ERR_MSG });
  }
  if (ctx.user.isSuspended) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Your account has been suspended. Please contact support.",
    });
  }
}

const requireUser = t.middleware(async opts => {
  const { ctx, next } = opts;
  assertAuthenticated(ctx);

  // Enforce email verification for non-admin users
  if (!ctx.user.isEmailVerified && !isAdmin(ctx.user)) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Please verify your email address to continue.",
    });
  }

  return next({
    ctx: {
      ...ctx,
      user: ctx.user,
    },
  });
});

export const protectedProcedure = t.procedure.use(requireUser);

export const adminProcedure = t.procedure.use(
  t.middleware(async opts => {
    const { ctx, next } = opts;
    assertAuthenticated(ctx);

    if (!isAdmin(ctx.user)) {
      throw new TRPCError({ code: "FORBIDDEN", message: NOT_ADMIN_ERR_MSG });
    }

    return next({
      ctx: {
        ...ctx,
        user: ctx.user,
      },
    });
  })
);
