import type { Appointment, BookingOptions } from "@agendacerta/api/contracts";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { api, fieldErrors } from "../../lib/api";
import {
  addDays,
  formatDuration,
  formatMoment,
  formatMoney,
  formatPhone,
  toLocal,
} from "../../lib/format";
import { onSubmit } from "../../lib/submit";
import { useSave } from "../../lib/use-save";
import { Dialog } from "../Dialog";
import { SlotPicker } from "../SlotPicker";
import {
  Button,
  EmptyState,
  ErrorState,
  FormError,
  Loading,
  SelectField,
  TextArea,
  TextField,
} from "../ui";

export function NewAppointmentDialog({ onClose }: { onClose: () => void }) {
  const options = useQuery({
    queryKey: ["options"],
    queryFn: () => api<BookingOptions>("/options"),
  });
  return (
    <Dialog title="Novo agendamento" onClose={onClose}>
      {options.isPending && <Loading />}
      {options.error && <ErrorState error={options.error} onRetry={() => void options.refetch()} />}
      {options.data?.services.length === 0 && (
        <EmptyState title="Ninguém faz nenhum serviço ainda">
          O dono precisa cadastrar os serviços e dizer, na equipe, quem faz cada um.
        </EmptyState>
      )}
      {options.data && options.data.services.length > 0 && (
        <NewAppointment options={options.data} onDone={onClose} />
      )}
    </Dialog>
  );
}

function NewAppointment({ options, onDone }: { options: BookingOptions; onDone: () => void }) {
  const [serviceId, setServiceId] = useState(options.services[0]!.id);
  const [chosenId, setChosenId] = useState<number | null>(null);
  const [startsAt, setStartsAt] = useState<string | null>(null);

  const able = options.professionals.filter(({ serviceIds }) => serviceIds.includes(serviceId));
  // Trocar o serviço pode deixar de fora quem estava escolhido.
  const professional = able.find(({ id }) => id === chosenId) ?? able[0]!;
  const today = toLocal(new Date()).date;
  const moment = startsAt && toLocal(startsAt);

  const save = useSave({
    send: (form: FormData) =>
      api<Appointment>("/appointments", {
        method: "POST",
        body: {
          serviceId,
          professionalId: professional.id,
          startsAt,
          ...Object.fromEntries(form),
        },
      }),
    done: "Horário marcado",
    onDone,
  });
  const errors = fieldErrors(save.error);

  return (
    <form onSubmit={onSubmit(save.mutate)} className="grid gap-5" noValidate>
      <SelectField
        label="Serviço"
        value={serviceId}
        onChange={(event) => {
          setServiceId(Number(event.target.value));
          setStartsAt(null);
        }}
        error={errors.serviceId}
      >
        {options.services.map(({ id, name, durationMinutes, priceCents }) => (
          <option key={id} value={id}>
            {name}, {formatDuration(durationMinutes)}, {formatMoney(priceCents)}
          </option>
        ))}
      </SelectField>
      <SelectField
        label="Profissional"
        value={professional.id}
        onChange={(event) => {
          setChosenId(Number(event.target.value));
          setStartsAt(null);
        }}
        error={errors.professionalId}
      >
        {able.map(({ id, name }) => (
          <option key={id} value={id}>
            {name}
          </option>
        ))}
      </SelectField>

      {moment ? (
        <div className="flex items-center justify-between gap-4 rounded-md bg-tile py-2 pr-2 pl-4">
          <p className="font-semibold first-letter:uppercase">
            {formatMoment(moment.date, moment.time)}
          </p>
          <Button look="secondary" onClick={() => setStartsAt(null)}>
            Trocar horário
          </Button>
        </div>
      ) : (
        <SlotPicker
          path={`/availability?serviceId=${serviceId}&professionalId=${professional.id}`}
          today={today}
          lastDate={addDays(today, 365)}
          onSelect={setStartsAt}
        />
      )}

      <TextField label="Nome do cliente" name="customerName" error={errors.customerName} />
      <TextField
        label="WhatsApp (opcional)"
        name="customerPhone"
        type="tel"
        placeholder="(11) 91234-5678"
        onBlur={(event) => {
          event.target.value = formatPhone(event.target.value);
        }}
        error={errors.customerPhone}
      />
      <TextArea label="Observação (opcional)" name="note" maxLength={300} error={errors.note} />
      <FormError error={save.error} />
      <Button type="submit" busy={save.isPending} disabled={!startsAt} className="justify-self-end">
        {startsAt ? "Marcar horário" : "Escolha o horário"}
      </Button>
    </form>
  );
}
