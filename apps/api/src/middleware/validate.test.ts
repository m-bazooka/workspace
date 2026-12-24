import { problemDetailsSchema, registerRequestSchema } from "@workspace/contracts";
import express, { type Response } from "express";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { ConflictError, ForbiddenError, UnauthorizedError } from "../shared/errors.js";
import { errorHandler } from "./error-handler.js";
import { requestId } from "./request-id.js";
import { validate } from "./validate.js";

const app = express();
app.use(requestId);
app.use(express.json());

// Test-only endpoints exercise the middleware without inventing a public API route.
const exampleInput = z.object({
  body: registerRequestSchema,
  params: z.object({ id: z.uuid() }),
  query: z.object({ limit: z.coerce.number().int().min(1).max(100) }),
});

app.post(
  "/example/:id",
  validate(exampleInput),
  (_req, res: Response<unknown, { validated: z.output<typeof exampleInput> }>) => {
    const { body, params, query } = res.locals.validated;
    res.json({
      email: body.email,
      displayName: body.displayName,
      id: params.id,
      limit: query.limit,
    });
  },
);

app.post("/body-only", validate(z.object({ body: registerRequestSchema })), (_req, res) => {
  res.sendStatus(204);
});

const errors = [
  new UnauthorizedError(),
  new ForbiddenError(),
  new ConflictError("The resource already exists."),
];

for (const error of errors) {
  app.get(`/errors/${error.status}`, (_req, _res, next) => {
    next(error);
  });
}
app.use(errorHandler);

const id = "3f1c0a6e-6b2a-4d1e-9c7a-2b8f0d4e5a61";
const body = {
  email: "  Alex@Example.com ",
  displayName: " Alex ",
  password: "a".repeat(12),
};

describe("validate", () => {
  it("passes the parsed body, route params, and coerced query to the handler", async () => {
    const response = await request(app).post(`/example/${id}?limit=2`).send(body);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ email: "alex@example.com", displayName: "Alex", id, limit: 2 });
  });

  it("does not require route params or query fields when a route validates only its body", async () => {
    const response = await request(app).post("/body-only").send(body);

    expect(response.status).toBe(204);
  });

  it("returns a 422 Problem Details response covering all invalid request sections", async () => {
    const response = await request(app)
      .post("/example/not-a-uuid?limit=101")
      .set("X-Request-Id", "req-validation")
      .send({ ...body, email: "not-an-email" });

    expect(response.status).toBe(422);
    expect(response.headers["content-type"]).toMatch(/application\/problem\+json/);
    expect(response.headers["x-request-id"]).toBe("req-validation");
    const problem = problemDetailsSchema.parse(response.body);
    expect(problem).toMatchObject({
      type: "https://workspace.dev/problems/validation-error",
      title: "Validation failed",
      status: 422,
      requestId: "req-validation",
    });
    expect(problem.errors?.map(({ path }) => path).sort()).toEqual([
      "body.email",
      "params.id",
      "query.limit",
    ]);
  });
});

describe("API error types", () => {
  it.each([
    [401, "unauthorized"],
    [403, "forbidden"],
    [409, "conflict"],
  ])("returns %i Problem Details without validation errors", async (status, type) => {
    const response = await request(app).get(`/errors/${status}`).set("X-Request-Id", "req-error");

    expect(response.status).toBe(status);
    expect(response.headers["content-type"]).toMatch(/application\/problem\+json/);
    const problem = problemDetailsSchema.parse(response.body);
    expect(problem).toMatchObject({
      type: `https://workspace.dev/problems/${type}`,
      status,
      requestId: "req-error",
    });
    expect(problem).not.toHaveProperty("errors");
  });
});
