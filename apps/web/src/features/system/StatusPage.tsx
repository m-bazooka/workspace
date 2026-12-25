import { useQuery } from "@tanstack/react-query";
import { healthResponseSchema, type HealthResponse } from "@workspace/contracts";
import { Link } from "react-router";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { apiGet } from "@/lib/api-client";

async function fetchReadiness(signal: AbortSignal): Promise<HealthResponse> {
  // A non-2xx response (for example 503 when the database is down) throws an
  // ApiError inside apiGet, so only a 2xx body reaches the schema check.
  const body = await apiGet("/health/ready", signal);
  const health = healthResponseSchema.parse(body);
  // Belt and braces: a 2xx body that says it is not ok is still not ready.
  if (health.status !== "ok" || health.checks.database !== "up") {
    throw new Error("The API reported that it is not ready");
  }
  return health;
}

export function StatusPage() {
  const readiness = useQuery({
    queryKey: ["health", "ready"],
    queryFn: ({ signal }) => fetchReadiness(signal),
    retry: false,
  });

  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col gap-6 p-6">
      <h1 className="text-2xl font-semibold tracking-tight">WorkSpace</h1>
      <nav className="flex flex-wrap gap-4 text-sm" aria-label="Account">
        <Link className="underline" to="/login">
          Log in
        </Link>
        <Link className="underline" to="/register">
          Create an account
        </Link>
        <Link className="underline" to="/account">
          Account
        </Link>
        <Link className="underline" to="/orgs/new">
          Organizations
        </Link>
      </nav>

      <Card>
        <CardHeader>
          <CardTitle>API status</CardTitle>
          <CardDescription>Calls GET /health/ready through the dev proxy.</CardDescription>
        </CardHeader>
        <CardContent>
          {readiness.isPending ? (
            <p role="status">Checking the API…</p>
          ) : readiness.isError ? (
            <div role="alert" className="flex flex-col items-start gap-3">
              <p className="font-medium text-destructive">API is not ready</p>
              <Button onClick={() => void readiness.refetch()}>Try again</Button>
            </div>
          ) : (
            <div role="status" className="flex flex-col gap-1">
              <p className="font-medium">API is ready</p>
              <p>Database is up</p>
              <p className="text-muted-foreground">Version {readiness.data.version}</p>
            </div>
          )}
        </CardContent>
      </Card>
    </main>
  );
}
