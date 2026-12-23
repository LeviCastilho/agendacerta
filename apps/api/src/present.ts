import { cancelDeadline, isOpen, type AppointmentRow } from "./booking";
import type { Appointment, Receipt } from "./contracts";
import { localDate, localMinute, timeOf } from "./time";

export function toAppointment(row: AppointmentRow): Appointment {
  const startMinute = localMinute(row.startsAt);
  const minutesUntil = (end: Date) => startMinute + (+end - +row.startsAt) / 60_000;
  return {
    id: row.id,
    code: row.code,
    status: row.status,
    date: localDate(row.startsAt),
    startMinute,
    endMinute: minutesUntil(row.endsAt),
    busyUntilMinute: minutesUntil(row.busyUntil),
    customerName: row.customerName,
    customerPhone: row.customerPhone,
    note: row.note,
    priceCents: row.priceCents,
    service: row.service,
    professional: row.professional,
  };
}

/** O que o próprio cliente vê. O telefone fica de fora: o link pode ser repassado. */
export function toReceipt(row: AppointmentRow, cancelLimitHours: number, now: Date): Receipt {
  const cancelUntil = cancelDeadline(row.startsAt, cancelLimitHours);
  return {
    code: row.code,
    status: row.status,
    customerName: row.customerName,
    service: row.service.name,
    professional: row.professional.name,
    date: localDate(row.startsAt),
    time: timeOf(localMinute(row.startsAt)),
    durationMinutes: (+row.endsAt - +row.startsAt) / 60_000,
    priceCents: row.priceCents,
    cancelUntil: cancelUntil.toISOString(),
    canCancel: isOpen(row.status) && now <= cancelUntil,
  };
}
