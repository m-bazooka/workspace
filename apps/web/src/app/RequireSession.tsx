import type { ReactNode } from "react";
import { Navigate } from "react-router";
import { Button } from "@/components/ui/button";
import { useCurrentUser } from "@/features/auth/hooks";

export function RequireSession({ children }: { children: ReactNode }) {
  const currentUser = useCurrentUser();

  if (currentUser.isSuccess && currentUser.data === null) {
    return <Navigate to="/login" replace />;
  }

  if (currentUser.isPending) {
    return (
      <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center p-6">
        <p role="status">Checking your session…</p>
      </main>
    );
  }

  if (currentUser.isError) {
    return (
      <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-3 p-6">
        <p className="text-destructive" role="alert">
          Could not check your session.
        </p>
        <Button
          className="justify-self-start"
          disabled={currentUser.isFetching}
          onClick={() => void currentUser.refetch()}
        >
          Try again
        </Button>
      </main>
    );
  }

  return children;
}
