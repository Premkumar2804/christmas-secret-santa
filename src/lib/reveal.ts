import "server-only";

export type RevealMode = "auto" | "manual" | "disabled";

export interface EventSettingsRow {
  event_id: string;
  name_reveal_mode: RevealMode;
  name_reveal_at: string | null;
  name_released_at: string | null;
  name_revoked: boolean;
  address_reveal_mode: RevealMode;
  address_reveal_at: string | null;
  address_released_at: string | null;
  address_revoked: boolean;
  phone_reveal_mode: RevealMode;
  phone_reveal_at: string | null;
  phone_released_at: string | null;
  phone_revoked: boolean;
  task_reveal_mode?: RevealMode | null;
  task_reveal_at?: string | null;
  task_released_at?: string | null;
  task_revoked?: boolean | null;
  santa_reveal_mode?: RevealMode | null;
  santa_reveal_at?: string | null;
  santa_released_at?: string | null;
  santa_revoked?: boolean | null;
}

/**
 * Evaluates whether a reveal field (name, address, or phone) is currently authorized
 * using the server's clock (`nowMs`). Never trust client-side timers.
 */
export function isFieldRevealed(
  mode: RevealMode,
  scheduledAt: string | null,
  releasedAt: string | null,
  revoked: boolean,
  nowMs: number = Date.now(),
): boolean {
  if (revoked || mode === "disabled") return false;
  if (releasedAt !== null) {
    const relMs = Date.parse(releasedAt);
    if (!Number.isNaN(relMs) && relMs <= nowMs) return true;
  }
  if (mode === "auto" && scheduledAt !== null) {
    const schedMs = Date.parse(scheduledAt);
    if (!Number.isNaN(schedMs) && schedMs <= nowMs) return true;
  }
  return false;
}

export interface RevealAuthorization {
  nameRevealed: boolean;
  addressRevealed: boolean;
  phoneRevealed: boolean;
  taskRevealed: boolean;
  santaRevealed: boolean;
}

export function evaluateReveal(settings: EventSettingsRow | null, nowMs: number = Date.now()): RevealAuthorization {
  if (!settings) {
    return { nameRevealed: false, addressRevealed: false, phoneRevealed: false, taskRevealed: false, santaRevealed: false };
  }
  const taskMode = settings.task_reveal_mode ?? "auto";
  const taskRevoked = Boolean(settings.task_revoked);
  const taskAt = settings.task_reveal_at ?? null;
  const taskRel = settings.task_released_at ?? null;
  const taskRevealed =
    !taskRevoked &&
    taskMode !== "disabled" &&
    (taskAt === null && taskMode === "auto"
      ? true
      : isFieldRevealed(taskMode, taskAt, taskRel, taskRevoked, nowMs));

  const santaRevealed = isFieldRevealed(
    settings.santa_reveal_mode ?? "manual",
    settings.santa_reveal_at ?? null,
    settings.santa_released_at ?? null,
    Boolean(settings.santa_revoked),
    nowMs,
  );

  return {
    nameRevealed: isFieldRevealed(
      settings.name_reveal_mode,
      settings.name_reveal_at,
      settings.name_released_at,
      settings.name_revoked,
      nowMs,
    ),
    addressRevealed: isFieldRevealed(
      settings.address_reveal_mode,
      settings.address_reveal_at,
      settings.address_released_at,
      settings.address_revoked,
      nowMs,
    ),
    phoneRevealed: isFieldRevealed(
      settings.phone_reveal_mode,
      settings.phone_reveal_at,
      settings.phone_released_at,
      settings.phone_revoked,
      nowMs,
    ),
    taskRevealed,
    santaRevealed,
  };
}
