import { z } from "zod";
import { isValidTimezone } from "@/lib/time";

const trimmed = (min: number, max: number) => z.string().trim().min(min).max(max);

export const profileFields = {
  fullName: trimmed(2, 120),
  phone: z.string().trim().regex(/^[0-9+()\- ]{7,20}$/, "Enter a valid phone number"),
  country: trimmed(2, 80),
  state: trimmed(2, 80),
  city: trimmed(2, 80),
  address: trimmed(5, 500),
  postalCode: trimmed(3, 12),
  giftPreferences: z.string().trim().max(1000).optional().or(z.literal("")),
};

export const registrationSchema = z.object({
  eventId: z.string().uuid().optional(),
  ...profileFields,
});
export type RegistrationInput = z.infer<typeof registrationSchema>;

/** Email is never accepted from the browser for registration: it comes from the verified session. */
export const profileUpdateSchema = z.object(profileFields).partial().refine((o) => Object.keys(o).length > 0, "Nothing to update");

const localDateTime = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, "Use YYYY-MM-DDTHH:mm").optional().or(z.literal(""));
const revealMode = z.enum(["auto", "manual", "disabled"]);

export const eventCreateSchema = z.object({
  name: trimmed(3, 120),
  description: z.string().trim().max(2000).optional(),
  celebrationDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  timezone: z.string().default("Asia/Kolkata").refine(isValidTimezone, "Unknown timezone"),
  registrationOpensAt: localDateTime,
  registrationClosesAt: localDateTime,
  selectionOpensAt: localDateTime,
  selectionClosesAt: localDateTime,
  profileLockAt: localDateTime,
  nameReveal: z.object({ mode: revealMode.default("auto"), at: localDateTime }).default({ mode: "auto" }),
  addressReveal: z.object({ mode: revealMode.default("auto"), at: localDateTime }).default({ mode: "auto" }),
  phoneReveal: z.object({ mode: revealMode.default("auto"), at: localDateTime }).default({ mode: "auto" }),
});
export type EventCreateInput = z.infer<typeof eventCreateSchema>;

export const eventActionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("set_registration_open"), value: z.boolean() }),
  z.object({ action: z.literal("set_selection_open"), value: z.boolean() }),
  z.object({ action: z.literal("reopen_registration") }),
  z.object({
    action: z.literal("update_event"),
    name: trimmed(3, 120),
    description: z.string().trim().max(2000).optional(),
    celebrationDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    timezone: z.string().default("Asia/Kolkata").refine(isValidTimezone, "Unknown timezone"),
    registrationOpensAt: localDateTime,
    registrationClosesAt: localDateTime,
    selectionOpensAt: localDateTime,
    selectionClosesAt: localDateTime,
    profileLockAt: localDateTime,
  }),
]);

export const idSchema = z.string().uuid();
