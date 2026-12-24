/** Formato das respostas da API. O site importa só estes tipos. */

export type Role = "OWNER" | "EMPLOYEE";
export type AppointmentStatus = "SCHEDULED" | "CONFIRMED" | "DONE" | "NO_SHOW" | "CANCELED";
export type TimeOffKind = "DAY_OFF" | "BLOCK";

export type ApiErrorBody = {
  error: { code: string; message: string; fields?: Record<string, string> };
};

// ---------- Página pública ----------

export type BusinessInfo = {
  name: string;
  /** Só dígitos. Vazio quando não foi configurado. */
  whatsapp: string;
  /** Dia de hoje na barbearia. */
  today: string;
  maxDaysAhead: number;
  cancelLimitHours: number;
  /** Existe conta pública de demonstração: o que for digitado aqui fica visível nela. */
  isDemo: boolean;
};

export type ServiceOption = {
  id: number;
  name: string;
  description: string;
  durationMinutes: number;
  priceCents: number;
};

export type ProfessionalOption = { id: number; name: string; specialty: string };

export type Slot = { startsAt: string; time: string };
export type AvailableDay = { date: string; slots: Slot[] };

/** O que o cliente vê do próprio agendamento, pelo link com token. */
export type Receipt = {
  code: string;
  status: AppointmentStatus;
  customerName: string;
  service: string;
  professional: string;
  date: string;
  time: string;
  durationMinutes: number;
  priceCents: number;
  /** Até quando dá para cancelar pelo link. */
  cancelUntil: string;
  canCancel: boolean;
};

// ---------- Painel ----------

export type SessionUser = {
  id: number;
  name: string;
  email: string;
  role: Role;
  professionalId: number | null;
  isDemo: boolean;
};

/** Horários em minutos do dia no relógio da barbearia (9h é 540). */
export type Appointment = {
  id: number;
  code: string;
  status: AppointmentStatus;
  date: string;
  startMinute: number;
  endMinute: number;
  /** Fim da limpeza. */
  busyUntilMinute: number;
  customerName: string;
  customerPhone: string;
  note: string;
  priceCents: number;
  service: { id: number; name: string };
  professional: { id: number; name: string };
};

export type HistoryAction = "CREATED" | "RESCHEDULED" | "STATUS_CHANGED" | "CANCELED";

export type HistoryMoment = { date: string; time: string; professional: string };

export type HistoryEntry = {
  id: number;
  action: HistoryAction;
  /** Nome de quem fez. */
  actor: string;
  byCustomer: boolean;
  createdAt: string;
  from?: HistoryMoment | AppointmentStatus;
  to?: HistoryMoment | AppointmentStatus;
  appointment: { id: number; code: string; customerName: string; professional: string };
};

export type AppointmentDetail = Appointment & { history: HistoryEntry[] };

export type HistoryPage = { items: HistoryEntry[]; nextBefore: number | null };

export type DayBlock = {
  id: number;
  kind: TimeOffKind;
  reason: string;
  startMinute: number;
  endMinute: number;
};

export type AgendaLane = {
  date: string;
  professionalId: number;
  shift: {
    startMinute: number;
    endMinute: number;
    breakStartMinute: number | null;
    breakEndMinute: number | null;
  } | null;
  blocks: DayBlock[];
};

export type Agenda = {
  today: string;
  /** Minuto atual na barbearia, para a linha do "agora". */
  nowMinute: number;
  days: string[];
  professionals: { id: number; name: string }[];
  lanes: AgendaLane[];
  appointments: Appointment[];
};

/** O que cada pessoa pode escolher ao marcar um horário pelo painel. */
export type BookingOptions = {
  services: ServiceOption[];
  professionals: { id: number; name: string; serviceIds: number[] }[];
};

export type Service = ServiceOption & { cleanupMinutes: number; active: boolean };

export type WorkingDay = {
  weekday: number;
  start: string;
  end: string;
  breakStart: string | null;
  breakEnd: string | null;
};

export type TimeOffItem = {
  id: number;
  kind: TimeOffKind;
  reason: string;
  startsAt: string;
  endsAt: string;
};

export type Professional = {
  id: number;
  name: string;
  specialty: string;
  active: boolean;
  serviceIds: number[];
  hours: WorkingDay[];
  /** Folgas e bloqueios de hoje em diante. */
  timeOff: TimeOffItem[];
};

export type User = SessionUser & { active: boolean };

/** Conta de senha pública, que só existe na demonstração. */
export type DemoAccount = { role: Role; email: string; password: string };

export type BusinessSettings = {
  businessName: string;
  whatsapp: string;
  minNoticeMinutes: number;
  maxDaysAhead: number;
  cancelLimitHours: number;
};
