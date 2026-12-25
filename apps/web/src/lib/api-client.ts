import { problemDetailsSchema, type ProblemDetails } from "@workspace/contracts";

// Thin wrapper around fetch for calling the API.
//
// Paths are same-origin (e.g. "/health/ready"). In development the Vite dev
// server proxies them to the API, so the browser never makes a cross-origin
// request and no CORS configuration is needed.

export type ApiErrorKind = "network" | "http" | "invalid-json";

export class ApiError extends Error {
  readonly kind: ApiErrorKind;
  /** HTTP status, or null when no response was received (network failure). */
  readonly status: number | null;
  /** Parsed JSON body of an error response, when there was one. */
  readonly body: unknown;
  /** Validated error details, if the response supplied a matching problem document. */
  readonly problem: ProblemDetails | undefined;

  constructor(
    kind: ApiErrorKind,
    message: string,
    details: { status?: number; body?: unknown; cause?: unknown } = {},
  ) {
    super(message, details.cause === undefined ? undefined : { cause: details.cause });
    this.name = "ApiError";
    this.kind = kind;
    this.status = details.status ?? null;
    this.body = details.body;
    const problem = problemDetailsSchema.safeParse(this.body);
    this.problem =
      problem.success && problem.data.status === this.status ? problem.data : undefined;
  }
}

const accept = "application/json, application/problem+json";

async function request(path: string, init: RequestInit): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(path, { ...init, credentials: "same-origin" });
  } catch (error) {
    init.signal?.throwIfAborted();
    throw new ApiError("network", "Could not reach the API", { cause: error });
  }

  if ((init.method === "POST" || init.method === "PATCH") && response.status === 204) {
    return undefined;
  }

  let body: unknown;
  try {
    body = await response.json();
  } catch (error) {
    init.signal?.throwIfAborted();
    // Let HTTP errors keep their status even when a proxy returned HTML or no body.
    if (response.ok) {
      throw new ApiError("invalid-json", "The API response was not valid JSON", {
        status: response.status,
        cause: error,
      });
    }
  }

  if (!response.ok) {
    throw new ApiError("http", `The API responded with status ${response.status}`, {
      status: response.status,
      body,
    });
  }
  return body;
}

// Successful JSON stays unknown until the feature validates it with its schema.
export function apiGet(path: string, signal?: AbortSignal): Promise<unknown> {
  return request(path, { headers: { Accept: accept }, ...(signal ? { signal } : {}) });
}

function apiWrite(method: "POST" | "PATCH", path: string, body?: unknown): Promise<unknown> {
  const headers = { Accept: accept, "X-Requested-With": "XMLHttpRequest" };
  return request(path, {
    method,
    ...(body === undefined
      ? { headers }
      : {
          headers: { ...headers, "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }),
  });
}

export function apiPost(path: string, body?: unknown): Promise<unknown> {
  return apiWrite("POST", path, body);
}

export function apiPatch(path: string, body: unknown): Promise<unknown> {
  return apiWrite("PATCH", path, body);
}
