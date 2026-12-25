import { organizationSlugSchema } from "@workspace/contracts";

const MAX_SLUG_LENGTH = 80;
const FALLBACK_SLUG = "organization";

// Turn a display name into a URL slug that matches organizationSlugSchema.
export function slugifyOrganizationName(name: string): string {
  const slug = name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, MAX_SLUG_LENGTH)
    .replace(/-+$/g, "");

  const candidate = slug.length > 0 ? slug : FALLBACK_SLUG;
  return organizationSlugSchema.parse(candidate);
}

// Keep the slug within 80 characters after adding -2, -3, and so on.
export function organizationSlugCandidate(base: string, attempt: number): string {
  if (attempt <= 1) {
    return base;
  }

  const suffix = `-${attempt}`;
  const truncated = base.slice(0, MAX_SLUG_LENGTH - suffix.length).replace(/-+$/g, "");
  const stem = truncated.length > 0 ? truncated : FALLBACK_SLUG;
  return organizationSlugSchema.parse(`${stem}${suffix}`);
}
