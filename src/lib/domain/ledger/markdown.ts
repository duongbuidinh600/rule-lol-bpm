/* Reading the fields, tables, and values of the Markdown ledger. */
import { headerKey } from "@/lib/riot-assets";
import type { TeamSide } from "../types";

export type Row = Record<string, string>;

export function field(body: string, name: string): string {
  const line = body.split("\n").find((row) => row.startsWith(`**${name}**`));
  if (!line) return "";
  return line
    .slice(name.length + 4)
    .replace(/^\s*[—–:-]\s*/, "")
    .trim();
}

export function invalid(value: string | undefined | null): boolean {
  return !value || /^[—–…-]$/.test(value);
}

export function numeric(value: string | undefined): number | null {
  if (invalid(value)) return null;
  const raw = value!.replace(/,/g, ".").replace(/−/g, "-");
  if (!/^[-+]?\d+(?:\.\d+)?$/.test(raw)) return null;
  const parsed = Number(raw);
  return parsed === 0 ? 0 : parsed;
}

export function statCount(value: string | undefined): number | null {
  const count = numeric(value);
  return count !== null && Number.isSafeInteger(count) && count >= 0
    ? count
    : null;
}

export function statIds(value: string | undefined): number[] {
  return (value || "")
    .split(",")
    .map((part) => statCount(part.trim()))
    .filter((id): id is number => id !== null && id > 0);
}

function clean(value: string): string {
  return value
    .trim()
    .replace(/^\*\*|\*\*$/g, "")
    .replace(/^`|`$/g, "");
}

export function parseTable(body: string, title: string): Row[] {
  const section = body
    .split(/(?=^#### )/m)
    .find((chunk) => chunk.startsWith(`#### ${title}`));
  if (!section) return [];
  const rows = section
    .split("\n")
    .filter((line) => line.trimStart().startsWith("|"))
    .map((line) => line.trim().slice(1, -1).split("|").map(clean));
  const columns = rows[0]?.map(headerKey) || [];
  return rows
    .slice(2)
    .filter((row) => row.some((value) => !invalid(value)))
    .map((row) =>
      Object.fromEntries(columns.map((col, i) => [col, row[i] || ""])),
    );
}

export function isoDate(value: string): string {
  const dmy = value.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (dmy) {
    return `${dmy[3]}-${dmy[2].padStart(2, "0")}-${dmy[1].padStart(2, "0")}`;
  }
  return value.match(/^\d{4}-\d{2}-\d{2}/)?.[0] || value;
}

export function elapsedSeconds(value: string): number | null {
  const parts = /^(\d+):([0-5]\d)$/.exec(value);
  return parts ? Number(parts[1]) * 60 + Number(parts[2]) : null;
}

export function parseSide(value: string | undefined): TeamSide | undefined {
  const normalized = headerKey(value || "");
  if (normalized === "xanh") return "blue";
  if (normalized === "do") return "red";
  return undefined;
}
