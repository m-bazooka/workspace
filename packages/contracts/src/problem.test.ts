import { describe, expect, it } from "vitest";
import { problemDetailsSchema } from "./problem.js";

const validationProblem = {
  type: "https://workspace.dev/problems/validation-error",
  title: "Validation failed",
  status: 422,
  detail: "The request body is invalid.",
  requestId: "01JTESTREQUESTID",
  errors: [{ path: "password", message: "Too small" }],
};

describe("problemDetailsSchema", () => {
  it("accepts a validation problem with field errors", () => {
    const result = problemDetailsSchema.safeParse(validationProblem);

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data).toEqual(validationProblem);
    }
  });

  it("accepts a problem without field errors", () => {
    const { errors: _errors, ...withoutErrors } = validationProblem;
    const result = problemDetailsSchema.safeParse(withoutErrors);

    expect(result.success).toBe(true);
  });

  it("rejects a problem that has no request id", () => {
    const { requestId: _requestId, ...withoutRequestId } = validationProblem;
    const result = problemDetailsSchema.safeParse(withoutRequestId);

    expect(result.success).toBe(false);
  });
});
