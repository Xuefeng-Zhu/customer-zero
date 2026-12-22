import type { Input } from "../src/contract";

function cell(value: string): string {
  return /[",\r\n]/.test(value) ? '"' + value.replaceAll('"', '""') + '"' : value;
}

// Legacy export treats small digit strings as numbers and dates as UTC.
// Its existing precision guard leaves long identifiers alone.
export function before({ kind, value }: Input): string {
  if (kind === "id" && /^\d{1,15}$/.test(value)) return cell(String(Number(value)));
  if (kind === "date") return cell(new Date(value).toISOString().slice(0, 10));
  return cell(value);
}

export function after({ kind, value }: Input): string {
  return cell(kind === "date" ? value.split("T", 1)[0] : value);
}
