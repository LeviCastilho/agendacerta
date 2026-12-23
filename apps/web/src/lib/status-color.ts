import type { AppointmentStatus } from "@agendacerta/api/contracts";

export const STATUS_COLOR: Record<AppointmentStatus, string> = {
  SCHEDULED: "border-edge bg-white text-ink",
  CONFIRMED: "border-bottle/40 bg-ok-tint text-bottle-deep",
  DONE: "border-transparent bg-mute-tint text-mute",
  NO_SHOW: "border-warn/40 bg-warn-tint text-warn",
  CANCELED: "border-mark/30 bg-mark-tint text-mark-deep",
};
