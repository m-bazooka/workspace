import { zodResolver } from "@hookform/resolvers/zod";
import {
  loginRequestSchema,
  registerRequestSchema,
  type LoginRequest,
  type RegisterRequest,
} from "@workspace/contracts";
import type { ComponentProps, ReactNode } from "react";
import { useForm, type UseFormRegisterReturn } from "react-hook-form";
import { Link, useNavigate } from "react-router";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ApiError } from "@/lib/api-client";
import { useLogin, useRegister } from "./hooks";

type AuthFieldName = keyof RegisterRequest;

function AuthField({
  binding,
  label,
  type,
  autoComplete,
  hint,
  error,
}: Pick<ComponentProps<"input">, "type" | "autoComplete"> & {
  binding: UseFormRegisterReturn<AuthFieldName>;
  label: string;
  hint?: string | undefined;
  error?: string | undefined;
}) {
  const { name } = binding;
  const describedBy = [hint && `${name}-hint`, error && `${name}-error`].filter(Boolean).join(" ");

  return (
    <div className="grid gap-1.5">
      <label className="font-medium" htmlFor={name}>
        {label}
      </label>
      <Input
        {...binding}
        id={name}
        type={type}
        autoComplete={autoComplete}
        aria-required="true"
        aria-invalid={Boolean(error)}
        aria-describedby={describedBy || undefined}
      />
      {hint && (
        <p id={`${name}-hint`} className="text-muted-foreground">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${name}-error`} className="text-destructive" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

function AuthCard({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center p-6">
      <Card>
        <CardHeader>
          <Link className="w-fit text-muted-foreground hover:underline" to="/">
            WorkSpace
          </Link>
          <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
          <CardDescription>{description}</CardDescription>
        </CardHeader>
        <CardContent>{children}</CardContent>
      </Card>
    </main>
  );
}

function FormError({ message }: { message: string | undefined }) {
  return message ? (
    <p className="text-destructive" role="alert">
      {message}
    </p>
  ) : null;
}

function reportSubmitError<Field extends AuthFieldName>(
  error: unknown,
  fields: readonly Field[],
  setError: (
    name: Field | "root.submit",
    error: { message: string; type: string },
    options?: {
      shouldFocus: boolean;
    },
  ) => void,
  action: "register" | "login",
) {
  const rootError = (message: string) => setError("root.submit", { type: "server", message });
  if (error instanceof ApiError) {
    if (error.status === 422) {
      let mapped = false;
      for (const field of fields) {
        const detail = error.problem?.errors?.find(({ path }) => path === `body.${field}`);
        if (detail) {
          setError(field, { type: "server", message: detail.message }, { shouldFocus: !mapped });
          mapped = true;
        }
      }
      if (!mapped) rootError("Check your entries and try again.");
      return;
    }
    if (action === "login" && error.status === 401) {
      rootError("Email or password is incorrect.");
      return;
    }
    if (action === "register" && error.status === 409) {
      rootError("An account already uses this email. Log in or use a different email.");
      return;
    }
    if (error.kind === "network") {
      rootError("Could not reach WorkSpace. Check your connection and try again.");
      return;
    }
  }
  rootError(
    action === "register"
      ? "Could not create your account. Try again."
      : "Could not log in. Try again.",
  );
}

export function RegisterPage() {
  const navigate = useNavigate();
  const registration = useRegister();
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<RegisterRequest>({
    resolver: zodResolver(registerRequestSchema),
    defaultValues: { displayName: "", email: "", password: "" },
  });

  const submit = handleSubmit(async (values) => {
    try {
      await registration.mutateAsync(values);
    } catch (error) {
      reportSubmitError(error, ["displayName", "email", "password"], setError, "register");
      return;
    }
    await navigate("/account", { replace: true });
  });

  return (
    <AuthCard title="Create an account" description="Get started with WorkSpace.">
      <form className="grid gap-4" onSubmit={(event) => void submit(event)} noValidate>
        <AuthField
          label="Display name"
          binding={register("displayName")}
          autoComplete="nickname"
          error={errors.displayName?.message}
        />
        <AuthField
          label="Email"
          binding={register("email")}
          type="email"
          autoComplete="email"
          error={errors.email?.message}
        />
        <AuthField
          label="Password"
          binding={register("password")}
          type="password"
          autoComplete="new-password"
          hint="Use 12 to 128 characters."
          error={errors.password?.message}
        />
        <FormError message={errors.root?.submit?.message} />
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? "Creating account…" : "Create account"}
        </Button>
      </form>
      <p className="mt-4 text-muted-foreground">
        Already have an account?{" "}
        <Link className="text-foreground underline" to="/login">
          Log in
        </Link>
      </p>
    </AuthCard>
  );
}

export function LoginPage() {
  const navigate = useNavigate();
  const login = useLogin();
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<LoginRequest>({
    resolver: zodResolver(loginRequestSchema),
    defaultValues: { email: "", password: "" },
  });

  const submit = handleSubmit(async (values) => {
    try {
      await login.mutateAsync(values);
    } catch (error) {
      reportSubmitError(error, ["email", "password"], setError, "login");
      return;
    }
    await navigate("/account", { replace: true });
  });

  return (
    <AuthCard title="Log in" description="Access your WorkSpace account.">
      <form className="grid gap-4" onSubmit={(event) => void submit(event)} noValidate>
        <AuthField
          label="Email"
          binding={register("email")}
          type="email"
          autoComplete="email"
          error={errors.email?.message}
        />
        <AuthField
          label="Password"
          binding={register("password")}
          type="password"
          autoComplete="current-password"
          error={errors.password?.message}
        />
        <FormError message={errors.root?.submit?.message} />
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? "Logging in…" : "Log in"}
        </Button>
      </form>
      <p className="mt-4 text-muted-foreground">
        New to WorkSpace?{" "}
        <Link className="text-foreground underline" to="/register">
          Create an account
        </Link>
      </p>
    </AuthCard>
  );
}
