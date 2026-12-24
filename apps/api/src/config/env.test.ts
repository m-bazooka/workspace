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
      APP_ORIGIN: "http://localhost:5173",
    });
  });

  it("rejects a missing DATABASE_URL", () => {
    expect(() => readEnv({})).toThrow(EnvError);
  });

  it("rejects a port that is not a number", () => {
    expect(() => readEnv({ DATABASE_URL: databaseUrl, PORT: "nope" })).toThrow(EnvError);
  });

  it("normalizes the configured origin to the form sent by browsers", () => {
    expect(
      readEnv({
        DATABASE_URL: databaseUrl,
        NODE_ENV: "production",
        APP_ORIGIN: "https://App.Example.com:443/",
      }).APP_ORIGIN,
    ).toBe("https://app.example.com");
    expect(readEnv({ DATABASE_URL: databaseUrl, APP_ORIGIN: "http://[::1]:5173" }).APP_ORIGIN).toBe(
      "http://[::1]:5173",
    );
  });

  it.each([
    "",
    "null",
    "localhost:5173",
    "ftp://app.example.com",
    "https://user:pass@app.example.com",
    "https://app.example.com/path",
    "https://app.example.com?query=x",
    "https://app.example.com#section",
    "https://app.example.com:99999",
    "https://app.example.com,https://other.example.com",
  ])("rejects a value that does not represent one HTTP(S) origin: %s", (origin) => {
    expect(() => readEnv({ DATABASE_URL: databaseUrl, APP_ORIGIN: origin })).toThrow(/APP_ORIGIN/);
  });

  it("requires an explicit origin in production", () => {
    expect(() => readEnv({ DATABASE_URL: databaseUrl, NODE_ENV: "production" })).toThrow(
      /APP_ORIGIN: Set the public browser origin in production/,
    );
  });
});
