import { Link, Navigate } from "react-router";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { useCurrentUser, useLogout } from "./hooks";

export function AccountPage() {
  const currentUser = useCurrentUser();
  const logout = useLogout();

  if (currentUser.isSuccess && currentUser.data === null) {
    return <Navigate to="/login" replace />;
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center p-6">
      <Card>
        <CardHeader>
          <Link className="w-fit text-muted-foreground hover:underline" to="/">
            WorkSpace
          </Link>
          <h1 className="text-2xl font-semibold tracking-tight">Account</h1>
        </CardHeader>
        <CardContent className="grid gap-4">
          {currentUser.isPending ? (
            <p role="status">Checking your session…</p>
          ) : currentUser.isError ? (
            <>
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
            </>
          ) : (
            <>
              <p>
                Signed in as <span className="font-semibold">{currentUser.data?.displayName}</span>.
              </p>
              <Link className="underline" to="/orgs/new">
                Create an organization
              </Link>
              {logout.isError && (
                <p className="text-destructive" role="alert">
                  Could not log out. Try again.
                </p>
              )}
              <Button
                className="justify-self-start"
                disabled={logout.isPending}
                onClick={() => logout.mutate()}
              >
                {logout.isPending ? "Logging out…" : "Log out"}
              </Button>
            </>
          )}
        </CardContent>
      </Card>
    </main>
  );
}
