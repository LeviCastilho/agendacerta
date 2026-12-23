import type { Professional, Service, TimeOffItem } from "@agendacerta/api/contracts";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Trash2 } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { ConfirmDialog } from "../components/Dialog";
import { HoursForm } from "../components/HoursForm";
import { ProfessionalFields } from "../components/ProfessionalFields";
import {
  Button,
  ErrorState,
  FormError,
  IconButton,
  Loading,
  PageHeader,
  Panel,
  SelectField,
  TextField,
} from "../components/ui";
import { api, fieldErrors } from "../lib/api";
import { addDays, formatShortDate, spokenTime, toLocal } from "../lib/format";
import { onSubmit } from "../lib/submit";
import { useSave } from "../lib/use-save";
import NotFoundPage from "./NotFoundPage";

export default function ProfessionalPage() {
  const id = Number(useParams().id);
  const [removing, setRemoving] = useState(false);
  const team = useQuery({
    queryKey: ["professionals"],
    queryFn: () => api<Professional[]>("/professionals"),
  });
  const services = useQuery({
    queryKey: ["services"],
    queryFn: () => api<Service[]>("/services"),
  });

  const error = team.error ?? services.error;
  if (error) {
    return (
      <ErrorState
        error={error}
        onRetry={() => {
          void team.refetch();
          void services.refetch();
        }}
      />
    );
  }
  if (!team.data || !services.data) return <Loading blocks={3} className="h-60" />;
  const professional = team.data.find((item) => item.id === id);
  if (!professional) return <NotFoundPage />;

  return (
    <>
      <Link
        to="/painel/equipe"
        className="mb-3 inline-flex min-h-11 items-center gap-2 text-bottle underline-offset-4 hover:underline"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        Equipe
      </Link>
      <PageHeader
        title={professional.name}
        action={
          <Button look="secondary" className="text-mark" onClick={() => setRemoving(true)}>
            Excluir
          </Button>
        }
      />
      <div className="grid items-start gap-5 xl:grid-cols-2">
        <div className="xl:col-span-2">
          <Panel title="Expediente">
            <HoursForm professional={professional} />
          </Panel>
        </div>
        <TimeOff professional={professional} />
        <Panel title="Dados">
          <Edit professional={professional} services={services.data} />
        </Panel>
      </div>
      {removing && <Remove professional={professional} onClose={() => setRemoving(false)} />}
    </>
  );
}

function Edit({ professional, services }: { professional: Professional; services: Service[] }) {
  const save = useSave({
    send: (body: object) => api(`/professionals/${professional.id}`, { method: "PUT", body }),
    done: "Dados salvos",
  });
  return (
    <ProfessionalFields
      professional={professional}
      services={services}
      onSave={save.mutate}
      busy={save.isPending}
      error={save.error}
    />
  );
}

function TimeOff({ professional }: { professional: Professional }) {
  const path = `/professionals/${professional.id}/time-off`;
  const [kind, setKind] = useState<TimeOffItem["kind"]>("DAY_OFF");
  const today = toLocal(new Date()).date;

  const add = useSave({
    send: (form: FormData) =>
      api(path, { method: "POST", body: { kind, ...Object.fromEntries(form) } }),
    done: kind === "DAY_OFF" ? "Folga marcada" : "Horário bloqueado",
  });
  const remove = useSave({
    send: (id: number) => api(`${path}/${id}`, { method: "DELETE" }),
    done: "Horário liberado",
  });
  const errors = fieldErrors(add.error);

  return (
    <Panel title="Folgas e bloqueios">
      {professional.timeOff.length === 0 ? (
        <p className="text-soft">Nenhuma folga ou bloqueio marcado daqui para a frente.</p>
      ) : (
        <ul className="grid gap-2">
          {professional.timeOff.map((item) => (
            <li
              key={item.id}
              className="flex items-center justify-between gap-3 rounded-md bg-mute-tint py-1.5 pr-1.5 pl-4"
            >
              <p>
                <strong>{describe(item)}</strong>
                {item.reason && <span className="text-soft"> {item.reason}</span>}
              </p>
              <IconButton
                label={`Remover ${describe(item)}`}
                disabled={remove.isPending}
                onClick={() => remove.mutate(item.id)}
              >
                <Trash2 className="size-5" aria-hidden="true" />
              </IconButton>
            </li>
          ))}
        </ul>
      )}
      <FormError error={remove.error} />

      <form
        onSubmit={onSubmit(add.mutate)}
        className="mt-6 grid gap-5 border-t border-line pt-6"
        noValidate
      >
        <SelectField
          label="Marcar"
          value={kind}
          onChange={(event) => {
            setKind(event.target.value as TimeOffItem["kind"]);
            add.reset();
          }}
        >
          <option value="DAY_OFF">Folga de um ou mais dias</option>
          <option value="BLOCK">Bloqueio de algumas horas</option>
        </SelectField>
        {kind === "DAY_OFF" ? (
          <div className="grid gap-5 sm:grid-cols-2">
            <TextField
              key="first"
              label="Primeiro dia"
              name="date"
              type="date"
              min={today}
              defaultValue={today}
              error={errors.date}
            />
            <TextField
              key="last"
              label="Último dia"
              name="endDate"
              type="date"
              min={today}
              defaultValue={today}
              error={errors.endDate}
            />
          </div>
        ) : (
          <div className="grid gap-5 sm:grid-cols-3">
            <TextField
              key="day"
              label="Dia"
              name="date"
              type="date"
              min={today}
              defaultValue={today}
              error={errors.date}
            />
            <TextField label="Das" name="start" type="time" step={900} error={errors.start} />
            <TextField label="Até" name="end" type="time" step={900} error={errors.end} />
          </div>
        )}
        <TextField label="Motivo (opcional)" name="reason" maxLength={120} error={errors.reason} />
        <FormError error={add.error} />
        <Button type="submit" busy={add.isPending} className="justify-self-start">
          {kind === "DAY_OFF" ? "Marcar folga" : "Bloquear horário"}
        </Button>
      </form>
    </Panel>
  );
}

/** "24/12", "24/12 a 26/12" ou "24/12, das 16h às 17h". */
function describe({ kind, startsAt, endsAt }: TimeOffItem): string {
  const [start, end] = [toLocal(startsAt), toLocal(endsAt)];
  if (kind === "BLOCK") {
    return `${formatShortDate(start.date)}, das ${spokenTime(start.time)} às ${spokenTime(end.time)}`;
  }
  // A folga termina à meia-noite do dia seguinte.
  const last = addDays(end.date, -1);
  return last === start.date
    ? formatShortDate(start.date)
    : `${formatShortDate(start.date)} a ${formatShortDate(last)}`;
}

function Remove({ professional, onClose }: { professional: Professional; onClose: () => void }) {
  const navigate = useNavigate();
  const remove = useSave({
    send: () => api(`/professionals/${professional.id}`, { method: "DELETE" }),
    done: "Profissional excluído",
    onDone: () => void navigate("/painel/equipe"),
  });
  return (
    <ConfirmDialog
      title={`Excluir ${professional.name}?`}
      confirmLabel="Excluir profissional"
      onConfirm={() => remove.mutate()}
      onClose={onClose}
      busy={remove.isPending}
      error={remove.error}
    >
      Não dá para desfazer. Quem já teve agendamento não pode ser excluído, só desativado.
    </ConfirmDialog>
  );
}
