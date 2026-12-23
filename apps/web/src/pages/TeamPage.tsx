import type { Professional, Service } from "@agendacerta/api/contracts";
import { useQuery } from "@tanstack/react-query";
import { ChevronRight, Plus } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { Dialog } from "../components/Dialog";
import { ProfessionalFields } from "../components/ProfessionalFields";
import { Button, EmptyState, ErrorState, Loading, PageHeader } from "../components/ui";
import { api } from "../lib/api";
import { plural, WEEKDAYS } from "../lib/labels";
import { useSave } from "../lib/use-save";

export default function TeamPage() {
  const [creating, setCreating] = useState(false);
  const team = useQuery({
    queryKey: ["professionals"],
    queryFn: () => api<Professional[]>("/professionals"),
  });

  return (
    <>
      <PageHeader
        title="Equipe"
        action={
          <Button onClick={() => setCreating(true)}>
            <Plus className="size-5" aria-hidden="true" />
            Novo profissional
          </Button>
        }
      >
        Quem atende, o que cada pessoa faz e em quais dias e horários.
      </PageHeader>

      {team.isPending && <Loading />}
      {team.error && <ErrorState error={team.error} onRetry={() => void team.refetch()} />}
      {team.data?.length === 0 && (
        <EmptyState title="Ninguém na equipe ainda">
          Cadastre quem atende para abrir a agenda.
        </EmptyState>
      )}
      <ul className="grid gap-2.5">
        {team.data?.map((professional) => (
          <li key={professional.id}>
            <Link
              to={`/painel/equipe/${professional.id}`}
              className="flex items-center gap-5 rounded-lg border border-line bg-white px-5 py-4 transition-colors hover:border-bottle"
            >
              <div className="grid flex-1 gap-x-6 gap-y-3 lg:grid-cols-[minmax(0,1fr)_24rem]">
                <div>
                  <h2 className="text-base">
                    {professional.name}
                    {!professional.active && (
                      <span className="ml-2 rounded bg-mute-tint px-2 py-0.5 text-sm font-semibold text-mute font-stretch-normal">
                        Desativado
                      </span>
                    )}
                  </h2>
                  <p className="text-soft">
                    {[
                      professional.specialty,
                      plural(professional.serviceIds.length, "serviço", "serviços"),
                    ]
                      .filter(Boolean)
                      .join(", ")}
                  </p>
                </div>
                <WeekStrip professional={professional} />
              </div>
              <ChevronRight className="size-5 shrink-0 text-bottle" aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
      {creating && <NewProfessional onClose={() => setCreating(false)} />}
    </>
  );
}

/** Os sete dias, com o expediente de cada um. */
function WeekStrip({ professional }: { professional: Professional }) {
  return (
    <ul className="grid grid-cols-7 gap-1 text-center text-xs">
      {WEEKDAYS.map((name, index) => {
        const hours = professional.hours.find(({ weekday }) => weekday === index + 1);
        return (
          <li
            key={name}
            className={`rounded px-0.5 py-1.5 ${hours ? "bg-ok-tint text-bottle-deep" : "bg-mute-tint text-mute"}`}
          >
            <span className="block font-semibold">{name.slice(0, 3)}</span>
            <span className="block tabular-nums">
              {hours ? `${short(hours.start)}-${short(hours.end)}` : "folga"}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

const short = (time: string) => (time.endsWith(":00") ? String(Number(time.slice(0, 2))) : time);

function NewProfessional({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate();
  const services = useQuery({
    queryKey: ["services"],
    queryFn: () => api<Service[]>("/services"),
  });
  const save = useSave({
    send: (body: object) => api<Professional>("/professionals", { method: "POST", body }),
    done: "Profissional cadastrado. Falta o expediente.",
    onDone: ({ id }) => void navigate(`/painel/equipe/${id}`),
  });
  return (
    <Dialog title="Novo profissional" onClose={onClose}>
      {services.isPending && <Loading />}
      {services.error && (
        <ErrorState error={services.error} onRetry={() => void services.refetch()} />
      )}
      {services.data && (
        <ProfessionalFields
          services={services.data}
          onSave={save.mutate}
          busy={save.isPending}
          error={save.error}
        />
      )}
    </Dialog>
  );
}
