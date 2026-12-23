import type { Professional, Role, User } from "@agendacerta/api/contracts";
import { useQuery } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { useState } from "react";
import { Dialog } from "../components/Dialog";
import {
  Button,
  Checkbox,
  ErrorState,
  FormError,
  Loading,
  PageHeader,
  SelectField,
  TextField,
} from "../components/ui";
import { api, fieldErrors } from "../lib/api";
import { ROLE } from "../lib/labels";
import { onSubmit } from "../lib/submit";
import { useSave } from "../lib/use-save";

export default function UsersPage() {
  const [editing, setEditing] = useState<User | "new" | null>(null);
  const users = useQuery({ queryKey: ["users"], queryFn: () => api<User[]>("/users") });
  const team = useQuery({
    queryKey: ["professionals"],
    queryFn: () => api<Professional[]>("/professionals"),
  });
  const error = users.error ?? team.error;

  return (
    <>
      <PageHeader
        title="Usuários"
        action={
          <Button disabled={!team.data} onClick={() => setEditing("new")}>
            <Plus className="size-5" aria-hidden="true" />
            Novo usuário
          </Button>
        }
      >
        O dono acessa tudo. O funcionário vê e cuida só da própria agenda.
      </PageHeader>

      {error && (
        <ErrorState
          error={error}
          onRetry={() => {
            void users.refetch();
            void team.refetch();
          }}
        />
      )}
      {!error && (!users.data || !team.data) && <Loading blocks={2} />}
      {users.data && team.data && (
        <ul className="grid max-w-4xl gap-2.5">
          {users.data.map((user) => {
            const professional = team.data.find(({ id }) => id === user.professionalId);
            return (
              <li
                key={user.id}
                className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-lg border border-line bg-white px-5 py-4"
              >
                <div className="min-w-0">
                  <h2 className="text-base">
                    {user.name}
                    {!user.active && (
                      <span className="ml-2 rounded bg-mute-tint px-2 py-0.5 text-sm font-semibold text-mute font-stretch-normal">
                        Sem acesso
                      </span>
                    )}
                  </h2>
                  <p className="break-words text-soft">
                    {ROLE[user.role]}
                    {professional && `, agenda de ${professional.name}`}. {user.email}
                  </p>
                </div>
                {user.isDemo ? (
                  <p className="text-sm text-soft">Conta de demonstração, não muda</p>
                ) : (
                  <Button look="secondary" onClick={() => setEditing(user)}>
                    Editar<span className="sr-only"> {user.name}</span>
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {editing && team.data && (
        <UserForm
          user={editing === "new" ? undefined : editing}
          team={team.data}
          onClose={() => setEditing(null)}
        />
      )}
    </>
  );
}

function UserForm({
  user,
  team,
  onClose,
}: {
  user?: User;
  team: Professional[];
  onClose: () => void;
}) {
  const [role, setRole] = useState<Role>(user?.role ?? "EMPLOYEE");
  const save = useSave({
    send: (form: FormData) =>
      api(user ? `/users/${user.id}` : "/users", {
        method: user ? "PUT" : "POST",
        body: {
          name: form.get("name"),
          email: form.get("email"),
          role,
          professionalId: Number(form.get("professionalId")) || null,
          active: form.has("active"),
          password: form.get("password") || undefined,
        },
      }),
    done: "Usuário salvo",
    onDone: onClose,
  });
  const errors = fieldErrors(save.error);

  return (
    <Dialog title={user ? "Editar usuário" : "Novo usuário"} onClose={onClose}>
      <form onSubmit={onSubmit(save.mutate)} className="grid gap-5" noValidate>
        <TextField label="Nome" name="name" defaultValue={user?.name} error={errors.name} />
        <TextField
          label="E-mail"
          name="email"
          type="email"
          autoComplete="off"
          defaultValue={user?.email}
          error={errors.email}
        />
        <SelectField
          label="Acesso"
          value={role}
          onChange={(event) => setRole(event.target.value as Role)}
        >
          <option value="EMPLOYEE">Funcionário: só a própria agenda</option>
          <option value="OWNER">Dono: tudo</option>
        </SelectField>
        {role === "EMPLOYEE" && (
          <SelectField
            label="Agenda de quem"
            name="professionalId"
            defaultValue={user?.professionalId ?? ""}
            error={errors.professionalId}
          >
            <option value="">Escolha o profissional</option>
            {team.map(({ id, name }) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </SelectField>
        )}
        <TextField
          label={user ? "Senha nova (opcional)" : "Senha inicial"}
          name="password"
          type="password"
          autoComplete="new-password"
          hint="Pelo menos 10 caracteres. A pessoa pode trocar depois em Minha conta."
          error={errors.password}
        />
        <Checkbox name="active" defaultChecked={user?.active ?? true}>
          Pode entrar no painel
        </Checkbox>
        <FormError error={save.error} />
        <Button type="submit" busy={save.isPending} className="justify-self-end">
          Salvar usuário
        </Button>
      </form>
    </Dialog>
  );
}
