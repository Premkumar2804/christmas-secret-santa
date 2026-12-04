import { describe, expect, it } from "vitest";
import * as XLSX from "xlsx";
import { parseParticipantWorkbook, participantTemplate, MAX_ROWS } from "./excel";

const HEAD = ["Full Name", "Email", "Phone Number", "Country", "State", "City", "Full Delivery Address", "PIN Code", "Gift Preferences"];
const row = (n: string, e: string) => [n, e, "+91 9876543210", "India", "Meghalaya", "Shillong", "12 Pine Road", "793001", ""];
function book(rows: unknown[][]): Buffer {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), "S");
  return XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;
}

describe("participant import", () => {
  it("accepts valid rows and normalises email", () => {
    const r = parseParticipantWorkbook(book([HEAD, row("Ann Lee", " ANN@Example.com "), row("Bob Ray", "bob@example.com")]));
    expect(r.fatal).toBeUndefined();
    expect(r.valid.map((v) => v.email)).toEqual(["ann@example.com", "bob@example.com"]);
    expect(r.errors).toEqual([]);
  });
  it("flags duplicate emails inside the file", () => {
    const r = parseParticipantWorkbook(book([HEAD, row("Ann Lee", "a@x.com"), row("Ann Again", "A@x.com")]));
    expect(r.valid).toHaveLength(1);
    expect(r.errors[0]).toMatchObject({ row: 3 });
    expect(r.errors[0].message).toMatch(/duplicate/);
  });
  it("reports per-row validation errors with spreadsheet row numbers", () => {
    const bad = row("Cy", "not-an-email");
    const r = parseParticipantWorkbook(book([HEAD, row("Ann Lee", "a@x.com"), bad]));
    expect(r.valid).toHaveLength(1);
    expect(r.errors[0].row).toBe(3);
  });
  it("rejects missing required columns", () => {
    const r = parseParticipantWorkbook(book([["Name", "Email"], ["Ann Lee", "a@x.com"]]));
    expect(r.fatal).toMatch(/Missing column/);
  });
  it("rejects non-xlsx content and empty files", () => {
    expect(parseParticipantWorkbook(Buffer.from("name,email\nx,y")).fatal).toMatch(/Not a valid/);
    expect(parseParticipantWorkbook(Buffer.alloc(0)).fatal).toBeTruthy();
  });
  it("rejects oversized sheets", () => {
    const rows = [HEAD, ...Array.from({ length: MAX_ROWS + 1 }, (_, i) => row(`Person ${i}`, `p${i}@x.com`))];
    expect(parseParticipantWorkbook(book(rows)).fatal).toMatch(/Too many rows/);
  });
  it("template round-trips as an empty (header-only) file", () => {
    expect(parseParticipantWorkbook(participantTemplate()).fatal).toMatch(/at least one participant/);
  });
});
