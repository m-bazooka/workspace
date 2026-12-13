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
