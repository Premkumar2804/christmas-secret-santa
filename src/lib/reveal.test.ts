import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { evaluateReveal, isFieldRevealed, type EventSettingsRow } from "./reveal";

describe("reveal authorization", () => {
  const base: EventSettingsRow = {
    event_id: "00000000-0000-0000-0000-000000000001",
    name_reveal_mode: "auto",
    name_reveal_at: "2026-12-23T04:30:00.000Z", // 10:00 AM IST
    name_released_at: null,
    name_revoked: false,
    address_reveal_mode: "auto",
    address_reveal_at: "2026-12-24T04:30:00.000Z",
    address_released_at: null,
    address_revoked: false,
    phone_reveal_mode: "manual",
    phone_reveal_at: null,
    phone_released_at: null,
    phone_revoked: false,
  };

  it("hides everything before scheduled reveal", () => {
    const before = Date.parse("2026-12-23T04:29:59.000Z");
    expect(evaluateReveal(base, before)).toEqual({
      nameRevealed: false,
      addressRevealed: false,
      phoneRevealed: false,
      taskRevealed: true,
      santaRevealed: false,
    });
  });

  it("reveals name automatically at deadline even if cron has not stamped released_at", () => {
    const atDeadline = Date.parse("2026-12-23T04:30:00.000Z");
    expect(evaluateReveal(base, atDeadline)).toEqual({
      nameRevealed: true,
      addressRevealed: false,
      phoneRevealed: false,
      taskRevealed: true,
      santaRevealed: false,
    });
  });

  it("keeps address and phone independently controllable", () => {
    const dec24 = Date.parse("2026-12-24T05:00:00.000Z");
    expect(evaluateReveal(base, dec24)).toEqual({
      nameRevealed: true,
      addressRevealed: true,
      phoneRevealed: false,
      taskRevealed: true,
      santaRevealed: false,
    });

    const withPhone = { ...base, phone_released_at: "2026-12-24T04:45:00.000Z" };
    expect(evaluateReveal(withPhone, dec24).phoneRevealed).toBe(true);
  });

  it("blocks access when revoked or disabled regardless of timestamps", () => {
    const after = Date.parse("2026-12-25T10:00:00.000Z");
    expect(isFieldRevealed("auto", "2026-12-23T00:00:00Z", "2026-12-23T00:00:00Z", true, after)).toBe(false);
    expect(isFieldRevealed("disabled", "2026-12-23T00:00:00Z", "2026-12-23T00:00:00Z", false, after)).toBe(false);
    expect(evaluateReveal({ ...base, task_revoked: true }, after).taskRevealed).toBe(false);
    expect(evaluateReveal({ ...base, santa_released_at: "2026-12-25T09:00:00Z" }, after).santaRevealed).toBe(true);
  });

  it("returns all false when settings are missing", () => {
    expect(evaluateReveal(null, Date.now())).toEqual({
      nameRevealed: false,
      addressRevealed: false,
      phoneRevealed: false,
      taskRevealed: false,
      santaRevealed: false,
    });
  });
});
