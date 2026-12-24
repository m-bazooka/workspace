import { createHash, randomBytes } from "node:crypto";
import type { CookieOptions, Response } from "express";
import type { Env } from "../../config/env.js";

const DAY_SECONDS = 24 * 60 * 60;
export const SESSION_ABSOLUTE_SECONDS = 30 * DAY_SECONDS;
export const SESSION_IDLE_SECONDS = 7 * DAY_SECONDS;
export const SESSION_REFRESH_SECONDS = 5 * 60;
export const SESSION_COOKIE_NAME = "workspace_session";

// 32 bytes encoded as unpadded base64url always produce 43 cookie-safe characters.
const sessionTokenPattern = /^[A-Za-z0-9_-]{43}$/;

export function generateSessionToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashSessionToken(token: string): Buffer {
  return createHash("sha256").update(token).digest();
}

export function readSessionToken(cookieHeader: string | undefined): string | undefined {
  let token: string | undefined;

  for (const entry of cookieHeader?.split(";") ?? []) {
    const cookie = entry.trim();
    const separator = cookie.indexOf("=");
    if (separator < 0 || cookie.slice(0, separator) !== SESSION_COOKIE_NAME) {
      continue;
    }

    const value = cookie.slice(separator + 1);
    // Do not choose between duplicate cookies. The server only emits unquoted base64url.
    if (token !== undefined || !sessionTokenPattern.test(value)) {
      return undefined;
    }
    token = value;
  }

  return token;
}

function sessionCookieOptions(environment: Env["NODE_ENV"]): CookieOptions {
  return { httpOnly: true, secure: environment !== "development", sameSite: "lax", path: "/" };
}

export function setSessionCookie(res: Response, token: string, environment: Env["NODE_ENV"]): void {
  res.cookie(SESSION_COOKIE_NAME, token, {
    ...sessionCookieOptions(environment),
    maxAge: SESSION_ABSOLUTE_SECONDS * 1000,
  });
}

export function clearSessionCookie(res: Response, environment: Env["NODE_ENV"]): void {
  res.clearCookie(SESSION_COOKIE_NAME, sessionCookieOptions(environment));
}
