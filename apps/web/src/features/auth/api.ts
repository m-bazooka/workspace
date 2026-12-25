import {
  currentUserSchema,
  publicUserSchema,
  type CurrentUser,
  type LoginRequest,
  type PublicUser,
  type RegisterRequest,
} from "@workspace/contracts";
import { ApiError, apiGet, apiPost } from "@/lib/api-client";

const authPath = "/api/v1/auth";

export async function register(input: RegisterRequest): Promise<PublicUser> {
  return publicUserSchema.parse(await apiPost(`${authPath}/register`, input));
}

export async function login(input: LoginRequest): Promise<PublicUser> {
  return publicUserSchema.parse(await apiPost(`${authPath}/login`, input));
}

export async function logout(): Promise<void> {
  await apiPost(`${authPath}/logout`);
}

export async function getCurrentUser(signal?: AbortSignal): Promise<CurrentUser | null> {
  try {
    return currentUserSchema.parse(await apiGet(`${authPath}/me`, signal));
  } catch (error) {
    // A missing session is a normal result. Network and server failures are not.
    if (error instanceof ApiError && error.status === 401) {
      return null;
    }
    throw error;
  }
}
