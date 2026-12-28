/** A patient is in exactly one of these places on the day. */
export const STATUSES = [
  "booked",
  "arrived",
  "in_visit",
  "checkout",
  "done",
  "no_show",
  "cancelled"
] as const;
export type Status = (typeof STATUSES)[number];

/**
 * Moves a person can make by hand. Starting and signing a visit, and paying in
 * full, move the patient on their own (see server/services/visits and billing).
 */
export const MOVES: Record<Status, readonly Status[]> = {
  booked: ["arrived", "no_show", "cancelled"],
  arrived: ["booked", "no_show", "cancelled"],
  in_visit: [],
  checkout: ["done"],
  done: [],
  no_show: ["booked", "arrived"],
  cancelled: []
};

export const canMove = (from: Status, to: Status) => MOVES[from].includes(to);

/** Bookings that hold their time slot. */
export const HOLDS_SLOT: readonly Status[] = ["booked", "arrived", "in_visit", "checkout", "done"];

export const VISIT_TYPES = ["new", "follow_up", "procedure"] as const;
export type VisitType = (typeof VISIT_TYPES)[number];

export const ROLES = ["doctor", "reception"] as const;
export type Role = (typeof ROLES)[number];

export const PAY_METHODS = ["mada", "cash", "card", "transfer"] as const;
export type PayMethod = (typeof PAY_METHODS)[number];
