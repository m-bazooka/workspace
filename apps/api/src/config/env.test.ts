import { describe, expect, it } from "vitest";
import { EnvError, readEnv } from "./env.js";

const databaseUrl = "postgres://user:pass@localhost:5433/db";

describe("readEnv", () => {
  it("applies defaults for everything except DATABASE_URL", () => {
    expect(readEnv({ DATABASE_URL: databaseUrl })).toEqual({
      NODE_ENV: "development",
      HOST: "127.0.0.1",
      PORT: 3001,
      DATABASE_URL: databaseUrl,
      LOG_LEVEL: "info",
    });
  });

  it("rejects a missing DATABASE_URL", () => {
    expect(() => readEnv({})).toThrow(EnvError);
  });

  it("rejects a port that is not a number", () => {
    expect(() => readEnv({ DATABASE_URL: databaseUrl, PORT: "nope" })).toThrow(EnvError);
  });
});
