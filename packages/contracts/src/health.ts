import { z } from "zod";

export const healthResponseSchema = z
  .object({
    status: z.enum(["ok", "error"]),
    version: z.string().min(1),
    checks: z.object({
      database: z.enum(["up", "down"]),
    }),
  })
  .refine((health) => !(health.status === "ok" && health.checks.database === "down"), {
    message: 'status "ok" is not allowed when the database check is "down"',
    path: ["status"],
  });

export type HealthResponse = z.infer<typeof healthResponseSchema>;

// Liveness does not look at the database, so it cannot use healthResponseSchema.
export const liveResponseSchema = z.object({
  status: z.literal("ok"),
});

export type LiveResponse = z.infer<typeof liveResponseSchema>;
