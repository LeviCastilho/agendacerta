import type { Service } from "@agendacerta/api/contracts";
import { useQuery } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { useState } from "react";
import { ConfirmDialog, Dialog } from "../components/Dialog";
import { Comb } from "../components/Logo";
import {
  Button,
  Checkbox,
  EmptyState,
  ErrorState,
  FormError,
  Loading,
  PageHeader,
  TextField,
} from "../components/ui";
import { api, fieldErrors } from "../lib/api";
import { formatDuration, formatMoney, parseMoney } from "../lib/format";
import { numberOf, onSubmit } from "../lib/submit";
import { useSave } from "../lib/use-save";

export default function ServicesPage() {
  const [editing, setEditing] = useState<Service | "new" | null>(null);
  const [removing, setRemoving] = useState<Service | null>(null);
  const services = useQuery({
    queryKey: ["services"],
    queryFn: () => api<Service[]>("/services"),
  });

  return (
    <>
      <PageHeader
        title="Serviços"
        action={
          <Button onClick={() => setEditing("new")}>
            <Plus className="size-5" aria-hidden="true" />
            Novo serviço
          </Button>
        }
      >
        A duração e a limpeza definem quais horários cabem na agenda.
      </PageHeader>

      {services.isPending && <Loading blocks={6} />}
      {services.error && (
        <ErrorState error={services.error} onRetry={() => void services.refetch()} />
      )}
      {services.data?.length === 0 && (
        <EmptyState title="Nenhum serviço cadastrado">
          Cadastre o primeiro e depois diga, na equipe, quem faz.
        </EmptyState>
      )}
      <ul className="grid gap-2.5">
        {services.data?.map((service) => (
          <li
            key={service.id}
            className="grid items-center gap-x-6 gap-y-3 rounded-lg border border-line bg-white px-5 py-4 lg:grid-cols-[minmax(0,1fr)_17rem_6rem_auto]"
          >
            <div>
              <h2 className="text-base">
                {service.name}
                {!service.active && (
                  <span className="ml-2 rounded bg-mute-tint px-2 py-0.5 text-sm font-semibold text-mute font-stretch-normal">
                    Desativado
                  </span>
                )}
              </h2>
              <p className="text-soft">{service.description}</p>
            </div>
            <div>
              <Comb minutes={service.durationMinutes} className="text-bottle" />
              <p className="mt-1 text-sm">
                {formatDuration(service.durationMinutes)}
                {service.cleanupMinutes > 0 &&
                  `, mais ${formatDuration(service.cleanupMinutes)} de limpeza`}
              </p>
            </div>
            <p className="font-bold font-stretch-expanded lg:text-right">
              {formatMoney(service.priceCents)}
            </p>
            <div className="flex gap-2">
              <Button look="secondary" onClick={() => setEditing(service)}>
                Editar<span className="sr-only"> {service.name}</span>
              </Button>
              <Button look="secondary" className="text-mark" onClick={() => setRemoving(service)}>
                Excluir<span className="sr-only"> {service.name}</span>
              </Button>
            </div>
          </li>
        ))}
      </ul>

      {editing && (
        <ServiceForm
          service={editing === "new" ? undefined : editing}
          onClose={() => setEditing(null)}
        />
      )}
      {removing && <RemoveService service={removing} onClose={() => setRemoving(null)} />}
    </>
  );
}

function ServiceForm({ service, onClose }: { service?: Service; onClose: () => void }) {
  const save = useSave({
    send: (form: FormData) =>
      api(service ? `/services/${service.id}` : "/services", {
        method: service ? "PUT" : "POST",
        body: {
          name: form.get("name"),
          description: form.get("description"),
          durationMinutes: numberOf(form, "durationMinutes"),
          cleanupMinutes: numberOf(form, "cleanupMinutes"),
          priceCents: parseMoney(String(form.get("price"))),
          active: form.has("active"),
        },
      }),
    done: "Serviço salvo",
    onDone: onClose,
  });
  const errors = fieldErrors(save.error);

  return (
    <Dialog title={service ? "Editar serviço" : "Novo serviço"} onClose={onClose}>
      <form onSubmit={onSubmit(save.mutate)} className="grid gap-5" noValidate>
        <TextField label="Nome" name="name" defaultValue={service?.name} error={errors.name} />
        <TextField
          label="Descrição (opcional)"
          name="description"
          defaultValue={service?.description}
          error={errors.description}
        />
        <div className="grid gap-5 sm:grid-cols-3">
          <TextField
            label="Duração (min)"
            name="durationMinutes"
            type="number"
            inputMode="numeric"
            defaultValue={service?.durationMinutes ?? 30}
            error={errors.durationMinutes}
          />
          <TextField
            label="Limpeza (min)"
            name="cleanupMinutes"
            type="number"
            inputMode="numeric"
            defaultValue={service?.cleanupMinutes ?? 5}
            error={errors.cleanupMinutes}
          />
          <TextField
            label="Preço (R$)"
            name="price"
            inputMode="decimal"
            placeholder="50,00"
            defaultValue={service && (service.priceCents / 100).toFixed(2).replace(".", ",")}
            error={errors.priceCents}
          />
        </div>
        <Checkbox name="active" defaultChecked={service?.active ?? true}>
          Aparece na página de agendamento
        </Checkbox>
        <FormError error={save.error} />
        <Button type="submit" busy={save.isPending} className="justify-self-end">
          Salvar serviço
        </Button>
      </form>
    </Dialog>
  );
}

function RemoveService({ service, onClose }: { service: Service; onClose: () => void }) {
  const remove = useSave({
    send: () => api(`/services/${service.id}`, { method: "DELETE" }),
    done: "Serviço excluído",
    onDone: onClose,
  });
  return (
    <ConfirmDialog
      title={`Excluir ${service.name}?`}
      confirmLabel="Excluir serviço"
      onConfirm={() => remove.mutate()}
      onClose={onClose}
      busy={remove.isPending}
      error={remove.error}
    >
      Não dá para desfazer. Um serviço que já teve agendamento não pode ser excluído, só desativado.
    </ConfirmDialog>
  );
}
