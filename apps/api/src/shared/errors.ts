import type { ProblemFieldError } from "@workspace/contracts";

export class AppError extends Error {
  readonly status: number;
  readonly title: string;
  readonly type: string;
  readonly detail: string;

  constructor(status: number, title: string, type: string, detail: string) {
    super(detail);
    this.name = "AppError";
    this.status = status;
    this.title = title;
    this.type = type;
    this.detail = detail;
  }
}

export class NotFoundError extends AppError {
  constructor(detail: string) {
    super(404, "Not found", "https://workspace.dev/problems/not-found", detail);
  }
}

export class InvalidJsonError extends AppError {
  constructor() {
    super(
      400,
      "Invalid JSON",
      "https://workspace.dev/problems/invalid-json",
      "The request body is not valid JSON.",
    );
  }
}

export class ValidationError extends AppError {
  constructor(readonly errors: readonly ProblemFieldError[]) {
    super(
      422,
      "Validation failed",
      "https://workspace.dev/problems/validation-error",
      "One or more request fields are invalid.",
    );
  }
}

export class UnauthorizedError extends AppError {
  constructor(detail = "Authentication is required.") {
    super(401, "Unauthorized", "https://workspace.dev/problems/unauthorized", detail);
  }
}

export class ForbiddenError extends AppError {
  constructor(detail = "You are not allowed to perform this action.") {
    super(403, "Forbidden", "https://workspace.dev/problems/forbidden", detail);
  }
}

export class ConflictError extends AppError {
  constructor(detail = "The request conflicts with the current state of the resource.") {
    super(409, "Conflict", "https://workspace.dev/problems/conflict", detail);
  }
}
