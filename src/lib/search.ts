export function escapeRegex(input: string): string {
  return input.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function sanitizeQuery(raw: string | null | undefined): string {
  if (!raw) return "";
  return raw.trim().slice(0, 100);
}
