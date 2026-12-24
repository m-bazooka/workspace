import type { RequestHandler } from "express";
import {
  findActiveSession,
  refreshSession,
  type SessionDatabase,
} from "../modules/auth/session.repository.js";
import { hashSessionToken, readSessionToken } from "../modules/auth/session.js";
import { UnauthorizedError } from "../shared/errors.js";

export function authenticate(database: SessionDatabase): RequestHandler {
  return async (req, _res, next) => {
    const token = readSessionToken(req.get("Cookie"));
    if (token === undefined) {
      throw new UnauthorizedError();
    }

    const session = await findActiveSession(database, hashSessionToken(token));
    if (session === null) {
      throw new UnauthorizedError();
    }

    if (session.refreshDue) {
      await refreshSession(database, session.id);
    }

    req.user = session.user;
    next();
  };
}
