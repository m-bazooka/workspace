import { zodResolver } from "@hookform/resolvers/zod";
import {
  createOrganizationRequestSchema,
  type CreateOrganizationRequest,
} from "@workspace/contracts";
import { useForm } from "react-hook-form";
import { useNavigate } from "react-router";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ApiError } from "@/lib/api-client";
import { useCreateOrganization } from "./hooks";

export function CreateOrganizationPage() {
  const navigate = useNavigate();
  const createOrganization = useCreateOrganization();
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<CreateOrganizationRequest>({
    resolver: zodResolver(createOrganizationRequestSchema),
    defaultValues: { name: "" },
  });

  const submit = handleSubmit(async (values) => {
    try {
      const organization = await createOrganization.mutateAsync(values);
      await navigate(`/orgs/${organization.id}`, { replace: true });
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
          error instanceof ApiError && error.kind === "network"
            ? "Could not reach WorkSpace. Check your connection and try again."
            : "Could not create the organization. Try again.",
      });
    }
  });

  return (
    <main className="mx-auto grid max-w-lg gap-4">
      <h1 className="text-2xl font-semibold tracking-tight">Create an organization</h1>
      <p className="text-muted-foreground">
        You will become the owner. The organization name can be changed later.
      </p>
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
          {isSubmitting ? "Creating organization…" : "Create organization"}
        </Button>
      </form>
    </main>
  );
}
