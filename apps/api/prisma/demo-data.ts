/** Barbearia fictícia da demonstração. Nenhum nome ou telefone aqui é de pessoa real. */

export const business = {
  businessName: "Barbearia Régua",
  whatsapp: "",
  minNoticeMinutes: 60,
  maxDaysAhead: 30,
  cancelLimitHours: 3,
};

export const services = [
  {
    key: "classico",
    name: "Corte clássico",
    description: "Tesoura e máquina, com acabamento na navalha.",
    durationMinutes: 40,
    cleanupMinutes: 5,
    priceCents: 50_00,
  },
  {
    key: "degrade",
    name: "Degradê na régua",
    description: "Transição do zero ao topo, com contorno alinhado.",
    durationMinutes: 55,
    cleanupMinutes: 5,
    priceCents: 65_00,
  },
  {
    key: "barba",
    name: "Barba com toalha quente",
    description: "Desenho, navalha e hidratação.",
    durationMinutes: 30,
    cleanupMinutes: 5,
    priceCents: 40_00,
  },
  {
    key: "combo",
    name: "Corte e barba",
    description: "O serviço completo, na mesma cadeira.",
    durationMinutes: 70,
    cleanupMinutes: 5,
    priceCents: 85_00,
  },
  {
    key: "infantil",
    name: "Corte infantil",
    description: "Até 12 anos, sem pressa.",
    durationMinutes: 30,
    cleanupMinutes: 5,
    priceCents: 40_00,
  },
  {
    key: "platinado",
    name: "Platinado",
    description: "Descoloração, matização e corte.",
    durationMinutes: 150,
    cleanupMinutes: 15,
    priceCents: 220_00,
  },
] as const;

export type ServiceKey = (typeof services)[number]["key"];

type Day = { weekday: number; start: number; end: number; pause?: [number, number] };
const days = (weekdays: number[], start: number, end: number, pause?: [number, number]): Day[] =>
  weekdays.map((weekday) => ({ weekday, start: start * 60, end: end * 60, pause }));

/** Todo dia da semana tem alguém trabalhando, para a agenda de hoje nunca abrir vazia. */
export const professionals: {
  name: string;
  specialty: string;
  services: ServiceKey[];
  hours: Day[];
}[] = [
  {
    name: "Caio Mendes",
    specialty: "Degradê e platinado",
    services: ["classico", "degrade", "combo", "infantil", "platinado"],
    hours: [...days([1, 2, 3, 4, 5], 9, 18, [12, 13]), ...days([6], 9, 14)],
  },
  {
    name: "Bruna Sales",
    specialty: "Tesoura e corte infantil",
    services: ["classico", "degrade", "barba", "combo", "infantil"],
    hours: [...days([2, 3, 4, 5], 10, 19, [13, 14]), ...days([6], 9, 17, [12, 13])],
  },
  {
    name: "Tadeu Lima",
    specialty: "Barba e navalha",
    services: ["classico", "barba", "combo"],
    hours: [...days([3, 4, 5, 6], 11, 20, [15, 16]), ...days([7, 1], 9, 14)],
  },
];

/** Senhas públicas, documentadas no README. As contas não conseguem trocar e-mail nem senha. */
export const accounts = [
  {
    name: "Nilo Barros",
    email: "dono@demo.example",
    password: "demo-dono-agenda",
    role: "OWNER",
    professional: null,
  },
  {
    name: "Caio Mendes",
    email: "caio@demo.example",
    password: "demo-caio-agenda",
    role: "EMPLOYEE",
    professional: "Caio Mendes",
  },
] as const;

export const customers = [
  "André Paiva",
  "Breno Tavares",
  "Cauã Ribeiro",
  "Davi Moraes",
  "Elias Fontes",
  "Fábio Quintela",
  "Gustavo Rocha",
  "Heitor Lemos",
  "Igor Brandão",
  "Jonas Pires",
  "Kauê Martins",
  "Luan Azevedo",
  "Murilo Castro",
  "Nando Vieira",
  "Otávio Reis",
  "Pedro Salles",
  "Renan Coelho",
  "Samuel Dias",
  "Téo Guimarães",
  "Vicente Prado",
  "Wesley Araújo",
  "Yuri Campos",
  "Alan Freitas",
  "Caetano Luz",
  "Danilo Teles",
  "Emanuel Braga",
  "Félix Antunes",
  "Hugo Sampaio",
  "Ivan Porto",
  "Leandro Mota",
];

/** Quem marca o corte infantil é o responsável, com o nome da criança. */
export const parents = [
  "Marta Nunes (Theo)",
  "Lívia Duarte (Bento)",
  "Rogério Alves (Ravi)",
  "Paula Sena (Gael)",
  "Célia Prates (Noah)",
  "Marcos Lira (Davi)",
  "Jussara Melo (Enzo)",
  "Tânia Rios (Caio)",
];

export const notes = [
  "",
  "",
  "",
  "",
  "Primeira vez aqui.",
  "Vou com meu filho.",
  "Prefiro sem máquina nas laterais.",
  "Posso atrasar 5 minutos.",
];

/** DDD 00 não existe: estes números nunca tocam no telefone de ninguém. */
export const DEMO_PHONE_PREFIX = "5500";
/** O mesmo cliente tem sempre o mesmo número. */
export const demoPhone = (name: string) => {
  const index = [...customers, ...parents].indexOf(name);
  return `${DEMO_PHONE_PREFIX}9${10_000_000 + index * 1_373}`;
};
