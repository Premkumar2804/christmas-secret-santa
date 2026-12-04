import { describe, expect, it } from "vitest";
import { formatInZone, utcToZonedLocal, zonedLocalToUtcIso } from "./time";

describe("timezone conversion", () => {
  it("converts Asia/Kolkata local time to UTC (+05:30)", () => {
    expect(zonedLocalToUtcIso("2026-12-23T10:00", "Asia/Kolkata")).toBe("2026-12-23T04:30:00.000Z");
  });
  it("round-trips", () => {
    const iso = zonedLocalToUtcIso("2026-12-24T09:15", "Asia/Kolkata");
    expect(utcToZonedLocal(iso, "Asia/Kolkata")).toBe("2026-12-24T09:15");
  });
  it("handles DST (New York winter vs summer)", () => {
    expect(zonedLocalToUtcIso("2026-12-23T10:00", "America/New_York")).toBe("2026-12-23T15:00:00.000Z");
    expect(zonedLocalToUtcIso("2026-07-01T10:00", "America/New_York")).toBe("2026-07-01T14:00:00.000Z");
  });
  it("rejects garbage", () => {
    expect(() => zonedLocalToUtcIso("tomorrow", "Asia/Kolkata")).toThrow();
  });
  it("formats in the event zone", () => {
    expect(formatInZone("2026-12-23T04:30:00.000Z", "Asia/Kolkata")).toMatch(/10:00/);
  });
});
