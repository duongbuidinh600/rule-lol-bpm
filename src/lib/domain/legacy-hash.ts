function safeDecode(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

/**
 * Resolves legacy hash fragments shared in group chat to clean App Router paths.
 * Returns null if the hash is empty, a skip link, or unrecognized.
 */
export function resolveLegacyHash(hash: string): string | null {
  const cleaned = hash.trim().replace(/^#\/?/, "");
  if (!cleaned) return null;

  const [head, ...rest] = cleaned.split("/");
  if (head === "bang-xep-hang") {
    return "/";
  }
  if (head === "lich-su") {
    const date = rest[0] ? safeDecode(rest[0]) : "";
    return date ? `/lich-su?date=${encodeURIComponent(date)}` : "/lich-su";
  }
  if (head === "chia-team") {
    return "/chia-team";
  }
  if (head === "nguoi-choi") {
    return "/nguoi-choi";
  }
  if (head === "phan-tich" && rest[0]) {
    const date = safeDecode(rest[0]);
    const player = rest.length > 1 ? safeDecode(rest.slice(1).join("/")) : "";
    const base = `/phan-tich/${encodeURIComponent(date)}`;
    return player ? `${base}?player=${encodeURIComponent(player)}` : base;
  }

  return null;
}
