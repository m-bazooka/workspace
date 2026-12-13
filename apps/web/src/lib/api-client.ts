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
  }
}

/**
 * GETs a path and returns the parsed JSON body (typed `unknown`: the caller
 * validates it with a schema). Throws ApiError on a network failure, a non-2xx
 * response, or a body that is not JSON.
 */
export async function apiGet(path: string, signal?: AbortSignal): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(path, {
      headers: { Accept: "application/json" },
      ...(signal ? { signal } : {}),
    });
  } catch (error) {
    throw new ApiError("network", "Could not reach the API", { cause: error });
  }

  let body: unknown;
  let jsonError: unknown;
  try {
    body = await response.json();
  } catch (error) {
    jsonError = error;
  }

  // Check the status first: an error response is an error even if its body is not JSON.
  if (!response.ok) {
    throw new ApiError("http", `The API responded with status ${response.status}`, {
      status: response.status,
      body,
    });
  }
  if (jsonError !== undefined) {
    throw new ApiError("invalid-json", "The API response was not valid JSON", {
      status: response.status,
      cause: jsonError,
    });
  }
  return body;
}
