import * as XLSX from "xlsx";
import { z } from "zod";
import { profileFields } from "@/lib/validation";

export const MAX_FILE_BYTES = 2 * 1024 * 1024;
export const MAX_ROWS = 500;

const rowSchema = z.object({ email: z.string().trim().toLowerCase().email().max(254), ...profileFields });
export type ParticipantRow = z.infer<typeof rowSchema>;

export interface ImportResult {
  valid: ParticipantRow[];
  errors: { row: number; message: string }[];
  fatal?: string;
}

const HEADERS: Record<string, keyof ParticipantRow> = {
  fullname: "fullName", name: "fullName", email: "email", emailaddress: "email",
  phone: "phone", phonenumber: "phone", mobile: "phone", country: "country", state: "state", city: "city",
  fulldeliveryaddress: "address", deliveryaddress: "address", address: "address",
  postalcode: "postalCode", pincode: "postalCode", pin: "postalCode", postal: "postalCode", zip: "postalCode",
  giftpreferences: "giftPreferences", preferences: "giftPreferences",
};
const norm = (s: string) => s.toLowerCase().replace(/[^a-z]/g, "");

/** Parses and validates an .xlsx buffer. Nothing is written here; the caller imports `valid` rows. */
export function parseParticipantWorkbook(buf: Buffer): ImportResult {
  const empty = { valid: [], errors: [] };
  if (buf.length === 0) return { ...empty, fatal: "The file is empty." };
  if (buf.length > MAX_FILE_BYTES) return { ...empty, fatal: "File is larger than 2 MB." };
  // .xlsx files are zip archives: check the magic bytes instead of trusting the extension/MIME type.
  if (!(buf[0] === 0x50 && buf[1] === 0x4b)) return { ...empty, fatal: "Not a valid .xlsx file." };

  let rows: unknown[][];
  try {
    const wb = XLSX.read(buf, { type: "buffer", cellFormula: false, cellHTML: false });
    const sheet = wb.Sheets[wb.SheetNames[0]];
    if (!sheet) return { ...empty, fatal: "The workbook has no sheets." };
    rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, raw: false, defval: "", blankrows: false });
  } catch {
    return { ...empty, fatal: "Could not read the workbook." };
  }
  if (rows.length < 2) return { ...empty, fatal: "Add a header row and at least one participant." };
  if (rows.length - 1 > MAX_ROWS) return { ...empty, fatal: `Too many rows (max ${MAX_ROWS}).` };

  const colToField = (rows[0] as unknown[]).map((h) => HEADERS[norm(String(h))]);
  const required: (keyof ParticipantRow)[] = ["fullName", "email", "phone", "country", "state", "city", "address", "postalCode"];
  const missing = required.filter((f) => !colToField.includes(f));
  if (missing.length) return { ...empty, fatal: `Missing column(s): ${missing.join(", ")}` };

  const valid: ParticipantRow[] = [];
  const errors: ImportResult["errors"] = [];
  const seen = new Set<string>();
  rows.slice(1).forEach((cells, i) => {
    const rowNo = i + 2; // spreadsheet row number
    const obj: Record<string, string> = {};
    colToField.forEach((field, c) => { if (field) obj[field] = String(cells[c] ?? "").trim(); });
    const parsed = rowSchema.safeParse(obj);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      errors.push({ row: rowNo, message: `${issue.path.join(".") || "row"}: ${issue.message}` });
      return;
    }
    if (seen.has(parsed.data.email)) { errors.push({ row: rowNo, message: `duplicate email in file (${parsed.data.email})` }); return; }
    seen.add(parsed.data.email);
    valid.push(parsed.data);
  });
  return { valid, errors };
}

/** Template admins can download so the columns match exactly. */
export function participantTemplate(): Buffer {
  const ws = XLSX.utils.aoa_to_sheet([
    ["Full Name", "Email", "Phone Number", "Country", "State", "City", "Full Delivery Address", "Postal / PIN Code", "Gift Preferences"],
  ]);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Participants");
  return XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;
}
