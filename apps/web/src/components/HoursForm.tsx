import type { Professional, WorkingDay } from "@agendacerta/api/contracts";
import { useState } from "react";
import { api, fieldErrors } from "../lib/api";
import { WEEKDAYS } from "../lib/labels";
import { onSubmit } from "../lib/submit";
import { useSave } from "../lib/use-save";
import { Button, Checkbox, FormError } from "./ui";

type Row = Record<"start" | "end" | "breakStart" | "breakEnd", string> & { works: boolean };

const toRow = (day: WorkingDay | undefined): Row => ({
  works: day !== undefined,
  start: day?.start ?? "09:00",
  end: day?.end ?? "18:00",
  breakStart: day?.breakStart ?? "",
  breakEnd: day?.breakEnd ?? "",
});

/** Expediente e pausa de cada dia da semana. */
export function HoursForm({ professional }: { professional: Professional }) {
  const [rows, setRows] = useState(() =>
    WEEKDAYS.map((_, index) =>
      toRow(professional.hours.find(({ weekday }) => weekday === index + 1)),
    ),
  );
  const change = (index: number, changes: Partial<Row>) =>
    setRows(rows.map((row, position) => (position === index ? { ...row, ...changes } : row)));

  const worked = rows.flatMap((row, index) => (row.works ? [{ row, weekday: index + 1 }] : []));
  const save = useSave({
    send: () =>
      api(`/professionals/${professional.id}/hours`, {
        method: "PUT",
        body: {
          days: worked.map(({ row, weekday }) => ({
            weekday,
            start: row.start,
            end: row.end,
            breakStart: row.breakStart || null,
            breakEnd: row.breakEnd || null,
          })),
        },
      }),
    done: "Expediente salvo",
  });

  // A API aponta "days.2.end": o 2 conta só os dias trabalhados.
  const errors = fieldErrors(save.error);
  const errorOf = (weekday: number) => {
    const position = worked.findIndex((item) => item.weekday === weekday);
    return Object.entries(errors).find(([field]) => field.startsWith(`days.${position}.`))?.[1];
  };

  return (
    <form onSubmit={onSubmit(() => save.mutate())} className="grid gap-5" noValidate>
      <ul className="divide-y divide-line">
        {rows.map((row, index) => {
          const name = WEEKDAYS[index]!;
          const error = errorOf(index + 1);
          const time = (field: keyof Omit<Row, "works">, label: string) => (
            <input
              type="time"
              step={900}
              aria-label={`${label}, ${name.toLowerCase()}`}
              aria-invalid={error ? true : undefined}
              value={row[field]}
              onChange={(event) => change(index, { [field]: event.target.value })}
              className="field-input w-28 py-2"
            />
          );
          return (
            <li key={name} className="py-2">
              <div className="flex flex-wrap items-center gap-x-8 gap-y-2">
                <div className="w-32">
                  <Checkbox
                    checked={row.works}
                    onChange={(event) => change(index, { works: event.target.checked })}
                  >
                    {name}
                  </Checkbox>
                </div>
                {row.works ? (
                  <>
                    <div className="flex items-center gap-2">
                      {time("start", "Início")}
                      <span className="text-soft">às</span>
                      {time("end", "Fim")}
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-soft">pausa</span>
                      {time("breakStart", "Início da pausa")}
                      <span className="text-soft">às</span>
                      {time("breakEnd", "Fim da pausa")}
                    </div>
                  </>
                ) : (
                  <span className="text-soft">Não trabalha</span>
                )}
              </div>
              {error && <p className="mt-1.5 text-sm text-mark">{error}</p>}
            </li>
          );
        })}
      </ul>
      <p className="text-sm text-soft">
        Quem já marcou continua na agenda, mesmo fora do expediente novo.
      </p>
      <FormError error={save.error} />
      <Button type="submit" busy={save.isPending} className="justify-self-start">
        Salvar expediente
      </Button>
    </form>
  );
}
