import { NavLink, Outlet, useNavigate, useParams } from "react-router";
import { Button } from "@/components/ui/button";
import { useCurrentUser, useLogout } from "@/features/auth/hooks";
import { useOrganizations } from "@/features/organizations/hooks";

export function AppShell() {
  const currentUser = useCurrentUser();
  const organizations = useOrganizations();
  const logout = useLogout();
  const navigate = useNavigate();
  const { orgId } = useParams();

  return (
    <div className="flex min-h-screen flex-col bg-background md:flex-row">
      <aside className="flex w-full shrink-0 flex-col border-b border-sidebar-border bg-sidebar p-4 text-sidebar-foreground md:w-56 md:border-r md:border-b-0">
        <NavLink className="mb-4 text-lg font-semibold tracking-tight md:mb-6" to="/account">
          WorkSpace
        </NavLink>
        <nav className="flex flex-wrap gap-1 md:grid" aria-label="Main">
          <NavLink className="rounded-md px-2 py-1.5 hover:bg-sidebar-accent" to="/orgs/new">
            Create organization
          </NavLink>
          <NavLink className="rounded-md px-2 py-1.5 hover:bg-sidebar-accent" to="/account">
            Account
          </NavLink>
        </nav>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3">
          <div className="grid gap-1">
            <label className="text-sm font-medium" htmlFor="organization-switcher">
              Organization
            </label>
            {organizations.isPending ? (
              <p role="status">Loading organizations…</p>
            ) : organizations.isError ? (
              <div className="flex items-center gap-2">
                <p className="text-destructive" role="alert">
                  Could not load organizations.
                </p>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={organizations.isFetching}
                  onClick={() => void organizations.refetch()}
                >
                  Try again
                </Button>
              </div>
            ) : organizations.data.length === 0 ? (
              <p>No organizations yet.</p>
            ) : (
              <select
                id="organization-switcher"
                className="h-8 min-w-48 rounded-lg border border-input bg-transparent px-2.5 text-sm"
                value={orgId ?? ""}
                onChange={(event) => {
                  const nextOrgId = event.target.value;
                  if (nextOrgId) {
                    void navigate(`/orgs/${nextOrgId}`);
                  }
                }}
              >
                <option value="">Select an organization</option>
                {organizations.data.map((organization) => (
                  <option key={organization.id} value={organization.id}>
                    {organization.name}
                  </option>
                ))}
              </select>
            )}
          </div>
          <div className="flex items-center gap-3">
            <p className="text-sm text-muted-foreground">{currentUser.data?.displayName}</p>
            <Button variant="outline" disabled={logout.isPending} onClick={() => logout.mutate()}>
              {logout.isPending ? "Logging out…" : "Log out"}
            </Button>
          </div>
        </header>
        {logout.isError && (
          <p className="px-4 pt-3 text-destructive" role="alert">
            Could not log out. Try again.
          </p>
        )}
        <div className="flex-1 p-6">
          <Outlet />
        </div>
      </div>
    </div>
  );
}
