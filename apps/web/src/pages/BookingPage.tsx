import type {
  BusinessInfo,
  ProfessionalOption,
  Receipt,
  ServiceOption,
} from "@agendacerta/api/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronRight, Shuffle } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { Comanda } from "../components/Comanda";
import { Comb } from "../components/Logo";
import { PublicFooter } from "../components/PublicFooter";
import { SlotPicker } from "../components/SlotPicker";
import {
  Button,
  EmptyState,
  ErrorState,
  FormError,
  Loading,
  TextArea,
  TextField,
} from "../components/ui";
import { api, fieldErrors, RequestError } from "../lib/api";
import {
  addDays,
  formatDuration,
  formatMoment,
  formatMoney,
  formatPhone,
  toLocal,
} from "../lib/format";
import { infoQuery, professionalsQuery, receiptQuery, servicesQuery } from "../lib/public-queries";
import { onSubmit } from "../lib/submit";

const ANYONE = "qualquer";

/**
 * O que já foi escolhido fica no endereço: o botão voltar do celular volta uma
 * etapa, recarregar não perde nada e dá para mandar o link de um serviço.
 */
export default function BookingPage() {
  const [params, setParams] = useSearchParams();
  const [contact, setContact] = useState({ name: "", phone: "", note: "" });
  const [notice, setNotice] = useState("");

  const info = useQuery(infoQuery);
  const services = useQuery(servicesQuery);
  const service = services.data?.find(({ id }) => String(id) === params.get("servico"));
  const professionals = useQuery(professionalsQuery(service?.id));

  const choice = service ? params.get("profissional") : null;
  const professional = professionals.data?.find(({ id }) => String(id) === choice);
  const withWhom = choice === ANYONE ? "Sem preferência" : professional?.name;
  const time = withWhom ? params.get("horario") : null;
  const startsAt = time && !Number.isNaN(Date.parse(time)) ? time : null;
  const when = startsAt ? toLocal(startsAt) : null;

  const step = !service ? 0 : !withWhom ? 1 : !when ? 2 : 3;
  const heading = useFocusOnChange(step);

  /** Escolhe uma etapa. As seguintes dependem dela, então são refeitas. */
  function choose(next: { servico?: number; profissional?: string | number; horario?: string }) {
    setNotice("");
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries(next)) {
      if (value !== undefined) query.set(key, String(value));
    }
    setParams(query);
  }

  const error = info.error ?? services.error ?? professionals.error;
  const chosen = {
    servico: service?.id,
    profissional: choice ?? undefined,
    horario: startsAt ?? undefined,
  };

  return (
    <div className="lg:grid lg:grid-cols-[minmax(24rem,5fr)_minmax(0,7fr)]">
      <title>{info.data ? `Marcar horário | ${info.data.name}` : "Marcar horário"}</title>
      <header className="tile-wall px-4 pt-6 pb-7 sm:px-8 lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col lg:justify-center lg:px-12">
        <div className="mx-auto w-full max-w-xl lg:max-w-md">
          <p className="flex min-h-6 items-center gap-3 font-bold font-stretch-expanded">
            <Comb minutes={35} className="text-mark" />
            {info.data?.name}
          </p>
          <h1 className="mt-5 text-3xl sm:text-4xl lg:text-5xl">Marque seu horário</h1>
          <p className="mt-3 text-lg text-soft">
            Aqui só aparece o que está livre de verdade. Não precisa criar conta.
          </p>
          <div className="mt-9 hidden drop-shadow-[0_10px_14px_rgb(20_33_28/0.12)] lg:block">
            <Comanda
              title={<p className="text-lg font-bold font-stretch-expanded">Sua comanda</p>}
              rows={[
                ["Serviço", service?.name],
                ["Com", withWhom],
                ["Quando", when ? formatMoment(when.date, when.time) : undefined],
                ["Duração", service && formatDuration(service.durationMinutes)],
                ["Valor", service && formatMoney(service.priceCents)],
              ]}
            />
          </div>
        </div>
      </header>

      <main className="px-4 py-8 sm:px-8 lg:px-14 lg:py-14">
        <div className="mx-auto grid max-w-xl grid-cols-1 gap-10">
          {error && !service ? (
            <ErrorState
              error={error}
              onRetry={() => {
                void info.refetch();
                void services.refetch();
              }}
            />
          ) : (
            <ol className="grid grid-cols-1 border-l-2 border-ink">
              <Step
                title="Serviço"
                question="O que vamos fazer?"
                state={stateOf(0, step)}
                heading={heading}
                notice={notice}
                value={
                  service &&
                  `${service.name}, ${formatDuration(service.durationMinutes)}, ${formatMoney(service.priceCents)}`
                }
                onChange={() => choose({})}
              >
                {services.isPending ? (
                  <Loading blocks={6} className="h-24" />
                ) : (
                  <Services
                    services={services.data ?? []}
                    onChoose={(id) => choose({ servico: id })}
                  />
                )}
              </Step>

              <Step
                title="Profissional"
                question="Com quem?"
                state={stateOf(1, step)}
                heading={heading}
                notice={notice}
                value={withWhom}
                onChange={() => choose({ servico: service?.id })}
              >
                {professionals.isPending && <Loading blocks={3} className="h-16" />}
                {professionals.error && (
                  <ErrorState
                    error={professionals.error}
                    onRetry={() => void professionals.refetch()}
                  />
                )}
                {professionals.data && (
                  <Professionals
                    professionals={professionals.data}
                    onChoose={(id) => choose({ servico: service?.id, profissional: id })}
                  />
                )}
              </Step>

              <Step
                title="Dia e horário"
                question="Quando?"
                state={stateOf(2, step)}
                heading={heading}
                notice={notice}
                value={when ? formatMoment(when.date, when.time) : undefined}
                onChange={() => choose({ ...chosen, horario: undefined })}
              >
                {info.data && service && (
                  <SlotPicker
                    path={`/public/availability?serviceId=${service.id}${professional ? `&professionalId=${professional.id}` : ""}`}
                    today={info.data.today}
                    lastDate={addDays(info.data.today, info.data.maxDaysAhead)}
                    onSelect={(horario) => choose({ ...chosen, horario })}
                  />
                )}
              </Step>

              <Step
                title="Seus dados"
                question="Para quem é o horário?"
                state={stateOf(3, step)}
                heading={heading}
                notice={notice}
              >
                {info.data && service && startsAt && (
                  <Contact
                    info={info.data}
                    request={{
                      serviceId: service.id,
                      professionalId: professional?.id ?? null,
                      startsAt,
                    }}
                    contact={contact}
                    onChange={setContact}
                    onLost={(message) => {
                      choose({ ...chosen, horario: undefined });
                      setNotice(message);
                    }}
                  />
                )}
              </Step>
            </ol>
          )}
          {info.data && <PublicFooter isDemo={info.data.isDemo} />}
        </div>
      </main>
    </div>
  );
}

type StepState = "done" | "open" | "next";
const stateOf = (index: number, current: number): StepState =>
  index < current ? "done" : index === current ? "open" : "next";

/** Ao mudar de etapa, leva a leitura para a pergunta nova. Na abertura da página, não mexe. */
function useFocusOnChange(step: number) {
  const heading = useRef<HTMLHeadingElement>(null);
  const previous = useRef(step);
  useEffect(() => {
    if (previous.current === step) return;
    previous.current = step;
    heading.current?.focus({ preventScroll: true });
    heading.current?.scrollIntoView({ block: "start", behavior: "smooth" });
  }, [step]);
  return heading;
}

/** Cada etapa é uma marca na régua da esquerda: longa e vermelha na etapa atual. */
function Step({
  title,
  question,
  state,
  heading,
  notice,
  value,
  onChange,
  children,
}: {
  title: string;
  question: string;
  state: StepState;
  heading: React.Ref<HTMLHeadingElement>;
  /** Por que a pessoa voltou para esta etapa. */
  notice: string;
  value?: string;
  onChange?: () => void;
  children: ReactNode;
}) {
  const open = state === "open";
  return (
    <li className={`relative pl-7 sm:pl-9 ${open ? "py-5" : "py-3"}`}>
      <span
        aria-hidden="true"
        className={`absolute left-0 h-0.5 ${open ? "top-8.5 w-5 bg-mark sm:w-6" : "top-6 w-3 bg-ink"}`}
      />
      {open ? (
        <>
          <h2 ref={heading} tabIndex={-1} className="scroll-mt-5 text-2xl outline-none sm:text-3xl">
            {question}
          </h2>
          {notice && (
            <p role="alert" className="mt-5 rounded-md bg-warn-tint px-4 py-3 text-warn">
              {notice}
            </p>
          )}
          <div className="mt-5">{children}</div>
        </>
      ) : state === "done" ? (
        <div className="flex items-center justify-between gap-4">
          <p>
            <span className="block text-sm text-soft">{title}</span>
            <span className="block font-semibold first-letter:uppercase">{value}</span>
          </p>
          <button
            type="button"
            onClick={onChange}
            className="min-h-11 shrink-0 rounded-md px-3 font-semibold text-bottle underline underline-offset-4 hover:bg-tile"
          >
            Trocar<span className="sr-only"> {title.toLowerCase()}</span>
          </button>
        </div>
      ) : (
        <p className="text-soft">{title}</p>
      )}
    </li>
  );
}

const optionClass =
  "group flex w-full items-center gap-4 rounded-lg border border-line bg-white px-4 py-3.5 text-left transition-colors hover:border-bottle hover:bg-ok-tint/40 sm:px-5";

function Services({
  services,
  onChoose,
}: {
  services: ServiceOption[];
  onChoose: (id: number) => void;
}) {
  if (services.length === 0) {
    return (
      <EmptyState title="Nenhum serviço disponível agora">
        A agenda ainda não foi aberta. Volte mais tarde.
      </EmptyState>
    );
  }
  return (
    <ul className="grid grid-cols-1 gap-2.5">
      {services.map((service) => (
        <li key={service.id}>
          <button type="button" onClick={() => onChoose(service.id)} className={optionClass}>
            <span className="min-w-0 flex-1">
              <span className="block text-lg leading-snug font-bold">{service.name}</span>
              <span className="block text-soft">{service.description}</span>
              <span className="mt-2.5 flex items-center gap-3 text-sm">
                <Comb minutes={service.durationMinutes} className="text-bottle" />
                <span className="shrink-0">{formatDuration(service.durationMinutes)}</span>
              </span>
            </span>
            <span className="text-lg font-bold whitespace-nowrap font-stretch-expanded">
              {formatMoney(service.priceCents)}
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

function Professionals({
  professionals,
  onChoose,
}: {
  professionals: ProfessionalOption[];
  onChoose: (id: number | typeof ANYONE) => void;
}) {
  return (
    <ul className="grid grid-cols-1 gap-2.5">
      <li>
        <button type="button" onClick={() => onChoose(ANYONE)} className={optionClass}>
          <span className="flex-1">
            <span className="block text-lg leading-snug font-bold">Sem preferência</span>
            <span className="block text-soft">Mostra os horários de todos.</span>
          </span>
          <Shuffle className="size-5 text-bottle" aria-hidden="true" />
        </button>
      </li>
      {professionals.map(({ id, name, specialty }) => (
        <li key={id}>
          <button type="button" onClick={() => onChoose(id)} className={optionClass}>
            <span className="flex-1">
              <span className="block text-lg leading-snug font-bold">{name}</span>
              <span className="block text-soft">{specialty}</span>
            </span>
            <ChevronRight className="size-5 text-bottle" aria-hidden="true" />
          </button>
        </li>
      ))}
    </ul>
  );
}

type ContactData = { name: string; phone: string; note: string };

function Contact({
  info,
  request,
  contact,
  onChange,
  onLost,
}: {
  info: BusinessInfo;
  request: { serviceId: number; professionalId: number | null; startsAt: string };
  contact: ContactData;
  onChange: (contact: ContactData) => void;
  /** O horário, o profissional ou o serviço deixou de estar disponível. */
  onLost: (message: string) => void;
}) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const book = useMutation({
    mutationFn: () =>
      api<{ token: string; receipt: Receipt }>("/public/appointments", {
        method: "POST",
        body: {
          ...request,
          customerName: contact.name,
          customerPhone: contact.phone,
          note: contact.note,
        },
      }),
    onSuccess: async ({ token, receipt }) => {
      queryClient.setQueryData(receiptQuery(token).queryKey, receipt);
      // Substitui o formulário no histórico: voltar não oferece marcar de novo o mesmo horário.
      await navigate(`/agendamento/${token}`, { replace: true });
    },
    onError: async (error) => {
      if (!(error instanceof RequestError)) return;
      const { startsAt, professionalId, serviceId } = error.fields;
      const changed = startsAt ?? professionalId ?? serviceId;
      if (error.status !== 409 && !changed) return;
      onLost(changed ?? error.message);
      await queryClient.invalidateQueries();
    },
  });
  const errors = fieldErrors(book.error);

  return (
    <form onSubmit={onSubmit(() => book.mutate())} className="grid gap-5" noValidate>
      {info.isDemo && (
        <p className="rounded-md bg-warn-tint px-4 py-3 text-warn">
          Esta é uma demonstração, e o painel dela é aberto. Use nome e telefone inventados.
        </p>
      )}
      <TextField
        label="Nome"
        autoComplete="name"
        value={contact.name}
        onChange={(event) => onChange({ ...contact, name: event.target.value })}
        error={errors.customerName}
      />
      <TextField
        label="WhatsApp com DDD"
        type="tel"
        inputMode="tel"
        autoComplete="tel-national"
        placeholder="(11) 91234-5678"
        value={contact.phone}
        onChange={(event) => {
          const { value, selectionEnd } = event.target;
          // Formatar com o cursor no meio do número jogaria o cursor para o fim.
          const atEnd = selectionEnd === value.length;
          onChange({ ...contact, phone: atEnd ? formatPhone(value) : value });
        }}
        error={errors.customerPhone}
      />
      <TextArea
        label="Observação (opcional)"
        maxLength={300}
        value={contact.note}
        onChange={(event) => onChange({ ...contact, note: event.target.value })}
        error={errors.note}
      />
      <FormError error={book.error} />
      <div>
        <Button type="submit" busy={book.isPending} className="min-h-13 w-full text-lg">
          Confirmar horário
        </Button>
        <p className="mt-3 text-soft">
          Você recebe um código e um link para cancelar, se precisar,{" "}
          {info.cancelLimitHours === 0
            ? "até o horário marcado."
            : `até ${info.cancelLimitHours}h antes.`}
        </p>
      </div>
    </form>
  );
}
