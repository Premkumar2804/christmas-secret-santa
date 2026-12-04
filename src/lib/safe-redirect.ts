/** Only allow same-site relative paths after login (blocks open-redirect via ?next=https://evil). */
export function safeNext(next: string | null | undefined, fallback = "/register"): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.includes("\\")) return fallback;
  return next;
}
