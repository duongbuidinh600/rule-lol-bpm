import { access, readFile } from "node:fs/promises";
import path from "node:path";
import {
  createSupabaseServiceClient,
  SupabaseStore,
} from "@/lib/adapters/supabase/store";

/**
 * Loads `.env.local` and `.env` from `cwd` without overriding already-set
 * process.env variables (zero external dependencies).
 */
export async function loadLocalEnv(cwd: string = process.cwd()): Promise<void> {
  for (const filename of [".env.local", ".env"]) {
    const filePath = path.join(cwd, filename);
    let raw: string;
    try {
      raw = await readFile(filePath, "utf8");
    } catch {
      continue;
    }
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eqIdx = trimmed.indexOf("=");
      if (eqIdx <= 0) continue;
      const key = trimmed.slice(0, eqIdx).trim();
      if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) continue;
      if (process.env[key] !== undefined) continue;
      let value = trimmed.slice(eqIdx + 1).trim();
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      process.env[key] = value;
    }
  }
}

export async function fileExists(filePath: string): Promise<boolean> {
  try {
    await access(filePath);
    return true;
  } catch {
    return false;
  }
}

export async function resolveFirstExistingPath(
  candidates: Array<string | undefined | null>,
): Promise<string | null> {
  for (const candidate of candidates) {
    if (!candidate) continue;
    if (await fileExists(candidate)) {
      return candidate;
    }
  }
  return null;
}

/**
 * Resolves an input file. A path the user typed must exist, because falling back would
 * silently import different data. Default locations are optional.
 */
export async function resolveInputPath(
  typedPath: string | undefined,
  defaultPaths: string[],
): Promise<string | null> {
  if (typedPath === undefined) return resolveFirstExistingPath(defaultPaths);
  if (!(await fileExists(typedPath))) {
    throw new Error(`File not found: ${typedPath}`);
  }
  return typedPath;
}

export function createCliSupabaseStore(): SupabaseStore {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !serviceKey) {
    throw new Error(
      "Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY environment variables.",
    );
  }
  return new SupabaseStore(createSupabaseServiceClient(url, serviceKey));
}

export function getCliFlagValue(argv: string[], flag: string): string | undefined {
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === flag && i + 1 < argv.length) {
      return argv[i + 1];
    }
    if (arg.startsWith(`${flag}=`)) {
      return arg.slice(flag.length + 1);
    }
  }
  return undefined;
}

export function hasCliFlag(argv: string[], flag: string): boolean {
  return argv.includes(flag);
}
