import { describe, expect, it } from "vitest";
import { organizationSlugCandidate, slugifyOrganizationName } from "./slug.js";

describe("slugifyOrganizationName", () => {
  it("lowercases a name and joins words with hyphens", () => {
    expect(slugifyOrganizationName("Acme Studio")).toBe("acme-studio");
  });

  it("strips accents and punctuation", () => {
    expect(slugifyOrganizationName("Café & Co.")).toBe("cafe-co");
  });

  it("falls back when the name has no slug characters", () => {
    expect(slugifyOrganizationName("!!!")).toBe("organization");
  });
});

describe("organizationSlugCandidate", () => {
  it("keeps the base slug on the first attempt", () => {
    expect(organizationSlugCandidate("acme-studio", 1)).toBe("acme-studio");
  });

  it("appends a numeric suffix on later attempts", () => {
    expect(organizationSlugCandidate("acme-studio", 2)).toBe("acme-studio-2");
  });

  it("truncates a long base so the suffixed slug stays within 80 characters", () => {
    const base = "a".repeat(80);
    const slug = organizationSlugCandidate(base, 12);
    expect(slug).toHaveLength(80);
    expect(slug.endsWith("-12")).toBe(true);
  });
});
