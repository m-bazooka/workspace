import { z } from "zod";

export const problemFieldErrorSchema = z.object({
  path: z.string(),
  message: z.string(),
});

// RFC 9457 Problem Details, plus the requestId and field errors this API adds.
export const problemDetailsSchema = z.object({
  type: z.string().min(1),
  title: z.string().min(1),
  status: z.number().int().min(400).max(599),
  detail: z.string(),
  requestId: z.string().min(1),
  errors: z.array(problemFieldErrorSchema).optional(),
});

export type ProblemFieldError = z.infer<typeof problemFieldErrorSchema>;
export type ProblemDetails = z.infer<typeof problemDetailsSchema>;
