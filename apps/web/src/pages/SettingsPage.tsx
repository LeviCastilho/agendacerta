import type { BusinessSettings } from "@agendacerta/api/contracts";
import { useQuery } from "@tanstack/react-query";
import {
  Button,
  ErrorState,
  FormError,
  Loading,
  PageHeader,
  Panel,
  SelectField,
  TextField,
} from "../components/ui";
import { api, fieldErrors } from "../lib/api";
import { formatDuration, formatPhone } from "../lib/format";
import { useUser } from "../lib/session";
import { numberOf, onSubmit } from "../lib/submit";
import { useSave } from "../lib/use-save";

const NOTICES = [0, 30, 60, 120, 240, 720, 1440, 2880];

export default function SettingsPage() {
  const settings = useQuery({
    queryKey: ["settings"],
    queryFn: () => api<BusinessSettings>("/settings"),
  });
  return (
    <>
      <PageHeader title="Configurações">
        Valem para quem marca pela página pública. No painel, a equipe marca sem esses limites.
      </PageHeader>
      {settings.isPending && <Loading blocks={1} className="h-96 max-w-2xl" />}
      {settings.error && (
        <ErrorState error={settings.error} onRetry={() => void settings.refetch()} />
      )}
      {settings.data && <SettingsForm settings={settings.data} />}
    </>
  );
}

function SettingsForm({ settings }: { settings: BusinessSettings }) {
  const user = useUser();
  const save = useSave({
    send: (form: FormData) =>
      api("/settings", {
        method: "PUT",
        body: {
          businessName: form.get("businessName"),
          // Campo desativado não entra no formulário.
          whatsapp: form.get("whatsapp") ?? settings.whatsapp,
          minNoticeMinutes: numberOf(form, "minNoticeMinutes"),
          maxDaysAhead: numberOf(form, "maxDaysAhead"),
          cancelLimitHours: numberOf(form, "cancelLimitHours"),
        },
      }),
    done: "Configurações salvas",
  });
  const errors = fieldErrors(save.error);
  const notices = [...new Set([...NOTICES, settings.minNoticeMinutes])].sort((a, b) => a - b);

  return (
    <form onSubmit={onSubmit(save.mutate)} className="grid max-w-2xl gap-5" noValidate>
      <Panel title="Negócio">
        <div className="grid gap-5">
          <TextField
            label="Nome"
            name="businessName"
            defaultValue={settings.businessName}
            error={errors.businessName}
          />
          <TextField
            label="WhatsApp que recebe os avisos"
            name="whatsapp"
            type="tel"
            placeholder={user.isDemo ? "Sem número" : "(11) 91234-5678"}
            defaultValue={formatPhone(settings.whatsapp)}
            disabled={user.isDemo}
            hint={
              user.isDemo
                ? "Travado na demonstração, para ninguém receber as mensagens dos outros."
                : "Sem número, o WhatsApp abre e o cliente escolhe para quem mandar."
            }
            error={errors.whatsapp}
          />
        </div>
      </Panel>
      <Panel title="Regras para o cliente">
        <div className="grid gap-5">
          <SelectField
            label="Antecedência mínima"
            name="minNoticeMinutes"
            defaultValue={settings.minNoticeMinutes}
            hint="Tempo entre marcar e ser atendido."
            error={errors.minNoticeMinutes}
          >
            {notices.map((minutes) => (
              <option key={minutes} value={minutes}>
                {minutes === 0 ? "Sem antecedência" : formatDuration(minutes)}
              </option>
            ))}
          </SelectField>
          <TextField
            label="Quantos dias para a frente dá para marcar"
            name="maxDaysAhead"
            type="number"
            inputMode="numeric"
            defaultValue={settings.maxDaysAhead}
            error={errors.maxDaysAhead}
          />
          <TextField
            label="Prazo para cancelar pelo link, em horas antes"
            name="cancelLimitHours"
            type="number"
            inputMode="numeric"
            defaultValue={settings.cancelLimitHours}
            hint="Com 0, dá para cancelar até a hora marcada."
            error={errors.cancelLimitHours}
          />
        </div>
      </Panel>
      <FormError error={save.error} />
      <Button type="submit" busy={save.isPending} className="justify-self-start">
        Salvar configurações
      </Button>
    </form>
  );
}
