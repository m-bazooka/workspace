import { QueryClient } from "@tanstack/react-query";

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        // Failures are shown to the user with an explicit "Try again" button,
        // instead of silently retrying in the background.
        retry: false,
      },
    },
  });
}

export const queryClient = createQueryClient();
