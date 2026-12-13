import { describe, expect, it } from "vitest";
import { EnvError, readEnv } from "./env.js";

describe("readEnv", () => {
  it("applies defaults when the process environment is empty", () => {
    expect(readEnv({})).toEqual({
      NODE_ENV: "development",
      HOST: "127.0.0.1",
      PORT: 3001,
      LOG_LEVEL: "info",
    });
  });

  it("rejects a port that is not a number", () => {
    expect(() => readEnv({ PORT: "nope" })).toThrow(EnvError);
  });
});
