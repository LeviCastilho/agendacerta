import type { Professional, Service } from "@agendacerta/api/contracts";
import { fieldErrors } from "../lib/api";
import { onSubmit } from "../lib/submit";
import { Button, Checkbox, FormError, TextField } from "./ui";

/** Nome, especialidade e o que a pessoa faz. Usado ao cadastrar e ao editar. */
export function ProfessionalFields({
  professional,
  services,
  onSave,
  busy,
  error,
}: {
  professional?: Professional;
  services: Service[];
  onSave: (body: object) => void;
  busy: boolean;
  error: Error | null;
}) {
  const errors = fieldErrors(error);
  return (
    <form
      onSubmit={onSubmit((form) =>
        onSave({
          name: form.get("name"),
          specialty: form.get("specialty"),
          serviceIds: form.getAll("serviceId").map(Number),
          active: form.has("active"),
        }),
      )}
      className="grid gap-5"
      noValidate
    >
      <TextField label="Nome" name="name" defaultValue={professional?.name} error={errors.name} />
      <TextField
        label="Especialidade (opcional)"
        name="specialty"
        defaultValue={professional?.specialty}
        hint="Aparece embaixo do nome na página de agendamento."
        error={errors.specialty}
      />
      <fieldset>
        <legend className="mb-1 font-semibold">Serviços que faz</legend>
        {services.length === 0 && <p className="text-soft">Nenhum serviço cadastrado ainda.</p>}
        <div className="grid sm:grid-cols-2">
          {services.map(({ id, name }) => (
            <Checkbox
              key={id}
              name="serviceId"
              value={id}
              defaultChecked={professional?.serviceIds.includes(id)}
            >
              {name}
            </Checkbox>
          ))}
        </div>
      </fieldset>
      <Checkbox name="active" defaultChecked={professional?.active ?? true}>
        Atende e aparece na página de agendamento
      </Checkbox>
      <FormError error={error} />
      <Button type="submit" busy={busy} className="justify-self-start">
        Salvar profissional
      </Button>
    </form>
  );
}
