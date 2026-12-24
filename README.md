# AgendaCerta

Agendamento para barbearia, salão ou clínica pequena: o cliente marca sozinho pela página pública e a equipe cuida da agenda no painel.

![Painel do AgendaCerta com a agenda do dia por profissional](docs/agenda.webp)

> Projeto de portfólio. A Barbearia Régua, a equipe e os clientes são fictícios.

**Quer testar?** Os e-mails e senhas de cada perfil estão em [Contas de demonstração](#contas-de-demonstração).

## O problema

Marcar horário por mensagem depende de alguém parar, olhar a agenda, responder e anotar. No meio do movimento, dois clientes ficam com o mesmo horário ou a cadeira fica vazia porque ninguém respondeu a tempo.

O AgendaCerta mostra só o que está livre de verdade e não deixa dois clientes levarem o mesmo horário, nem quando os dois tocam no botão ao mesmo tempo.

## O que ele faz

**Página pública, sem criar conta**

- Escolha do serviço, do profissional (ou "sem preferência"), do dia e da hora.
- Confirmação com código e um botão que abre o WhatsApp do negócio com o resumo pronto.
- Link próprio de cada agendamento, para consultar e cancelar até o prazo configurado.

![Página pública mostrando os horários livres do dia](docs/marcacao.webp)

**Painel da equipe**

- Agenda do dia e da semana, com filtro por profissional e por status.
- Marcar, remarcar, cancelar, confirmar, concluir e registrar falta.
- Serviços com duração, preço e tempo de limpeza. Profissionais com expediente, pausa, folgas e bloqueios.
- Histórico de quem marcou, remarcou, cancelou ou mudou cada agendamento, e quando.
- Regras para o cliente: antecedência mínima, quantos dias para a frente dá para marcar e prazo de cancelamento.

**Quem vê o quê**

- Dono: tudo.
- Funcionário: só a própria agenda.
- Cliente: só o próprio agendamento, pelo link.

## Stack

| Parte             | Tecnologias                                                   |
| ----------------- | ------------------------------------------------------------- |
| Site (`apps/web`) | React 19, TypeScript, Vite, Tailwind CSS, TanStack Query      |
| API (`apps/api`)  | Node, Express 5, Zod, Luxon, JWT em cookie httpOnly, Argon2id |
| Banco             | MySQL 8.4 com Prisma 7                                        |
| Testes            | Vitest, Supertest e Testing Library                           |

## Como rodar

Você precisa de Node 22.22 ou mais novo e de Docker, usado só para o MySQL.

```bash
npm install
cp .env.example .env
```

Preencha o `JWT_SECRET` no `.env`. O próprio arquivo traz o comando que gera um valor. Depois:

```bash
npm run db:up        # sobe o MySQL
npm run db:migrate   # cria as tabelas
npm run db:seed      # monta a barbearia de demonstração
npm run dev          # API e site juntos
```

- Página pública: <http://localhost:5176>
- Painel: <http://localhost:5176/entrar>

### Contas de demonstração

| Perfil      | E-mail              | Senha (só demonstração) |
| ----------- | ------------------- | ----------------------- |
| Dono        | `dono@demo.example` | `demo-dono-agenda`      |
| Funcionário | `caio@demo.example` | `demo-caio-agenda`      |

A tela de login tem um botão para entrar em cada uma. Ele só aparece quando a conta existe no banco, então uma instalação de verdade, sem o `db:seed`, não mostra nenhum.

Essas contas não podem trocar e-mail nem senha, e não podem mudar o WhatsApp do negócio. A regra está na API, não só na tela.

### Resetar a demonstração

```bash
npm run demo:reset
```

Apaga tudo e recria a barbearia em volta da data de hoje. O comando se recusa a rodar com `NODE_ENV=production` ou quando o banco não está na própria máquina.

Para só completar a agenda dos dias novos, sem apagar nada, rode `npm run db:seed` de novo.

### Testes e verificações

```bash
npm test            # precisa do MySQL no ar
npm run lint
npm run typecheck
npm run build
```

Os testes da API usam um banco próprio (`agendacerta_test`) e nunca encostam no de desenvolvimento.

### Variáveis de ambiente

| Variável              | Para que serve                             | Padrão      |
| --------------------- | ------------------------------------------ | ----------- |
| `DATABASE_URL`        | Conexão com o MySQL                        | obrigatória |
| `JWT_SECRET`          | Assina a sessão, com 32 caracteres ou mais | obrigatória |
| `WEB_ORIGIN`          | Endereço do site, o único liberado no CORS | obrigatória |
| `API_PORT`            | Porta da API                               | `4002`      |
| `TRUST_PROXY`         | Quantos proxies existem na frente da API   | `0`         |
| `MIGRATE_ON_START`    | Com `true`, cria as tabelas ao iniciar     | desligado   |
| `DEMO`                | Com `true`, recria a demonstração todo dia | desligado   |
| `PORT`                | Porta dada pela hospedagem                 | `API_PORT`  |
| `SHADOW_DATABASE_URL` | Banco auxiliar para criar migrations novas | só em dev   |

## Arquitetura

```
   apps/web                          apps/api                         MySQL

página pública ──► /api/public ──────┐
                                     ├──► booking.ts ──► trava, confere e grava
painel ──────────► /api, com sessão ─┘        │
                                              └── availability.ts
                                                  a conta de horário livre
```

- [`availability.ts`](apps/api/src/availability.ts) é uma função pura: recebe expediente, pausa, ocupações e serviço, e devolve os horários em que ele cabe.
- [`booking.ts`](apps/api/src/booking.ts) é o único lugar que marca, remarca, cancela e muda status. A página pública e o painel chamam as mesmas funções.
- O site importa da API só os tipos das respostas. Mudar uma resposta sem ajustar a tela quebra o `typecheck`.

## A regra anti-conflito

Mostrar só horário livre não basta: entre a tela carregar e o toque em "Confirmar", outra pessoa pode ter levado aquele horário. Por isso a decisão é do banco, em uma transação só:

1. **Trava o profissional.** `SELECT id FROM professionals WHERE id IN (...) ORDER BY id FOR UPDATE`. O segundo pedido espera aqui até o primeiro terminar.
2. **Confere de novo.** Com a trava na mão, refaz a conta de horário livre com a mesma função que montou a tela.
3. **Grava ou recusa.** Se o horário continua livre, cria o agendamento. Se não, responde 409 com "Esse horário acabou de ficar indisponível. Escolha outro.", e a página já volta com a lista atualizada.

Quatro detalhes fazem isso funcionar:

- **A trava é no profissional, não no horário.** Dois serviços podem se sobrepor sem começar juntos (14h com 40 minutos e 14h15 com 30). Um índice único no horário de início não veria esse conflito.
- **A transação usa `READ COMMITTED`.** No padrão do MySQL, `REPEATABLE READ`, a leitura feita antes da trava congela a foto da agenda. Quem esperou na fila não enxergaria a reserva que acabou de entrar.
- **"Sem preferência" trava todos os candidatos**, sempre em ordem de id, para duas transações nunca se travarem uma à outra. O horário fica com quem está mais livre no dia.
- **Folga, bloqueio, expediente e desativação usam a mesma trava.** Uma reserva não entra no meio de uma mudança de agenda.

Os testes disparam pedidos simultâneos contra um MySQL de verdade: mesmo horário, horários que se sobrepõem, "sem preferência" com mais pedidos do que profissionais, e reserva contra bloqueio.

### O que conta como horário livre

O serviço inteiro, mais o tempo de limpeza, precisa caber no expediente sem encostar em pausa, folga, bloqueio ou agendamento que não esteja cancelado. Passado, antecedência mínima e janela de dias são conferidos no servidor, não só escondidos na tela.

O banco guarda tudo em UTC. A conta do dia é feita em `America/Sao_Paulo`.

## Outras decisões técnicas

- **Link do agendamento:** token aleatório de 256 bits. O banco guarda só o hash, então quem tiver acesso ao banco não consegue abrir nem cancelar pelo link.
- **O preço e a duração ficam no agendamento.** Mudar o serviço depois não altera o que já foi combinado.
- **Remarcar volta o status para "agendado".** O cliente confirmou o horário antigo, não o novo.
- **Funcionário que tenta abrir o agendamento de outro recebe "não encontrado".** "Sem permissão" confirmaria que o registro existe.
- **Sessão conferida a cada requisição.** Desativar um acesso ou trocar a senha derruba a sessão na hora.
- **Limite por IP:** 10 senhas erradas em 15 minutos e 10 agendamentos em 10 minutos. Erro de preenchimento não conta como agendamento.
- **O WhatsApp abre por link `wa.me`**, com a mensagem pronta. Nada é enviado sozinho.

## Publicação

Em produção, a API também entrega o site. É uma aplicação só, em um endereço só, mais um banco MySQL ou MariaDB.

| O quê           | Valor                                 |
| --------------- | ------------------------------------- |
| Node            | 24                                    |
| Instalação      | `npm ci`                              |
| Build           | `npm run build`                       |
| Arquivo inicial | `apps/api/dist/server.js`             |
| Raiz do projeto | a raiz do repositório, não `apps/api` |

Variáveis de ambiente:

```bash
NODE_ENV=production      # cookie seguro (exige HTTPS) e site servido pela API
DATABASE_URL=mysql://usuario:senha@127.0.0.1:3306/banco
JWT_SECRET=              # gere um só para produção
WEB_ORIGIN=https://agenda.exemplo.com
TRUST_PROXY=1            # quantos proxies existem na frente
MIGRATE_ON_START=true    # cria as tabelas que faltam ao iniciar
DEMO=true                # só na demonstração
```

- **`MIGRATE_ON_START`** existe para hospedagem sem terminal. Com terminal, dá para deixar desligado e rodar `npm run db:migrate`.
- **`DEMO`** monta a barbearia fictícia e, uma vez por dia, **apaga tudo e recria**. Isso acontece quando a aplicação liga ou, se ela já estiver ligada, em até uma hora depois da meia-noite. Assim, o que um visitante escreveu some no dia seguinte, sem tarefa agendada. Se existir um único usuário que não seja de demonstração, ele não mexe em nada. Nunca ligue no banco de um negócio real.
- **Senha do banco:** símbolos como `@`, `#` e `/` precisam ser codificados na `DATABASE_URL`. Uma senha longa só com letras e números evita o problema.
- **O build roda sozinho no fim da instalação** quando `NODE_ENV=production`. Se a hospedagem não oferecer o comando para escolher, deixe o campo vazio.
- As ferramentas de build ficam em `dependencies` de propósito: há hospedagem que não instala `devDependencies`.

### Na Hostinger

1. Em **Websites → Add website**, crie um site do tipo **Web app** no subdomínio e importe este repositório do GitHub.
2. Use o framework **Other** e o arquivo inicial da tabela. Deixe a pasta de saída vazia. O campo de build pode ficar em **None**, desde que `NODE_ENV=production` esteja nas variáveis.
3. Crie o banco em **Databases** e preencha as variáveis. No endereço do banco, use `127.0.0.1`, não `localhost`.
4. Publique. A primeira abertura demora alguns segundos, enquanto as tabelas e a agenda são criadas.

Cada push na `main` publica de novo. Se a tela abrir com erro, o motivo está no log da aplicação.

## Fora do escopo

Pagamento online, SMS, aplicativo móvel, várias empresas no mesmo sistema e envio automático de mensagem.
