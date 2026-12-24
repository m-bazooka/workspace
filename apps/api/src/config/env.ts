import { z } from "zod";

const appOriginSchema = z
  .string()
  .trim()
  .regex(
    /^https?:\/\/[^/?#@\s\\]+\/?$/i,
    "Expected an HTTP(S) origin without a path or credentials.",
  )
  .pipe(z.url())
  .transform((value) => new URL(value).origin);

const envSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    HOST: z.string().min(1).default("127.0.0.1"),
    PORT: z.coerce.number().int().min(1).max(65535).default(3001),
    DATABASE_URL: z.string().min(1),
    LOG_LEVEL: z
      .enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"])
      .default("info"),
    APP_ORIGIN: appOriginSchema.optional(),
  })
  .transform((env, ctx) => {
    if (env.NODE_ENV === "production" && env.APP_ORIGIN === undefined) {
      ctx.addIssue({
        code: "custom",
        path: ["APP_ORIGIN"],
        message: "Set the public browser origin in production.",
      });
      return z.NEVER;
    }

    return { ...env, APP_ORIGIN: env.APP_ORIGIN ?? "http://localhost:5173" };
  });

export type Env = z.infer<typeof envSchema>;

export class EnvError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "EnvError";
  }
}

export function readEnv(source: NodeJS.ProcessEnv): Env {
  const parsed = envSchema.safeParse(source);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join(".") || "(root)"}: ${issue.message}`)
      .join("\n");
    throw new EnvError(`Invalid environment.\n${details}`);
  }
  return parsed.data;
}
