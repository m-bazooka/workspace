import { zodResolver } from "@hookform/resolvers/zod";
import {
  renameOrganizationRequestSchema,
  type RenameOrganizationRequest,
} from "@workspace/contracts";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { Link, useParams } from "react-router";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ApiError } from "@/lib/api-client";
import { useOrganization, useRenameOrganization } from "./hooks";

export function OrganizationPage() {
  const { orgId } = useParams();
  const organization = useOrganization(orgId);
  const renameOrganization = useRenameOrganization(orgId ?? "");
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<RenameOrganizationRequest>({
    resolver: zodResolver(renameOrganizationRequestSchema),
    defaultValues: { name: "" },
  });

  useEffect(() => {
    if (organization.data) {
      reset({ name: organization.data.name });
    }
  }, [organization.data, reset]);

  if (!orgId) {
    return (
      <p className="text-destructive" role="alert">
        Organization not found.
      </p>
    );
  }

  if (organization.isPending) {
    return <p role="status">Loading organization…</p>;
  }

  if (organization.isError) {
    const missing =
      organization.error instanceof ApiError &&
      (organization.error.status === 404 || organization.error.status === 422);
    return (
      <div className="grid max-w-lg gap-3">
        <p className="text-destructive" role="alert">
          {missing ? "Organization not found." : "Could not load the organization."}
        </p>
        {!missing && (
          <Button
            className="justify-self-start"
            disabled={organization.isFetching}
            onClick={() => void organization.refetch()}
          >
            Try again
          </Button>
        )}
        <Link className="underline" to="/orgs/new">
          Create an organization
        </Link>
      </div>
    );
  }

  const submit = handleSubmit(async (values) => {
    try {
      await renameOrganization.mutateAsync(values);
    } catch (error) {
      if (error instanceof ApiError && error.status === 422) {
        const detail = error.problem?.errors?.find(({ path }) => path === "body.name");
        setError("name", {
          type: "server",
          message: detail?.message ?? "Check the organization name and try again.",
        });
        return;
      }
      setError("root.submit", {
        type: "server",
        message:
          error instanceof ApiError && error.status === 403
            ? "Only an owner can rename this organization."
            : error instanceof ApiError && error.kind === "network"
              ? "Could not reach WorkSpace. Check your connection and try again."
              : "Could not rename the organization. Try again.",
      });
    }
  });

  return (
    <main className="mx-auto grid max-w-lg gap-4">
      <h1 className="text-2xl font-semibold tracking-tight">{organization.data.name}</h1>
      <p className="text-muted-foreground">
        Slug {organization.data.slug}. Your role is {organization.data.role}.
      </p>
      {organization.data.role === "owner" ? (
        <form className="grid gap-4" onSubmit={(event) => void submit(event)} noValidate>
          <div className="grid gap-1.5">
            <label className="font-medium" htmlFor="name">
              Organization name
            </label>
            <Input
              {...register("name")}
              id="name"
              autoComplete="organization"
              aria-required="true"
              aria-invalid={Boolean(errors.name)}
              aria-describedby={errors.name ? "name-error" : undefined}
            />
            {errors.name && (
              <p id="name-error" className="text-destructive" role="alert">
                {errors.name.message}
              </p>
            )}
          </div>
          {errors.root?.submit && (
            <p className="text-destructive" role="alert">
              {errors.root.submit.message}
            </p>
          )}
          <Button className="justify-self-start" type="submit" disabled={isSubmitting}>
            {isSubmitting ? "Saving name…" : "Save name"}
          </Button>
        </form>
      ) : (
        <p>Only an owner can rename this organization.</p>
      )}
    </main>
  );
}
