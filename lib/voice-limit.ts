import "server-only";

// Best-effort limit on voice requests, kept in this server instance's memory.
// It resets when the server restarts, so it slows abuse; it is not a guarantee.
const recent = new Map<string, number[]>();

export function voiceLimited(userId: string, max = 40): boolean {
  const now = Date.now();
  const hits = (recent.get(userId) ?? []).filter((t) => now - t < 3_600_000);
  if (hits.length >= max) return true;
  recent.set(userId, [...hits, now]);
  return false;
}
