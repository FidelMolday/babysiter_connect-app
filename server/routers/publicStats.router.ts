import { publicProcedure } from "../_core/trpc";
import { getPublicStats } from "../db";

export const publicStatsProc = publicProcedure.query(async () => {
  return getPublicStats();
});
