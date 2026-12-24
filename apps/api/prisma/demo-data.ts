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
    key: "raspado",
    name: "Máquina uma altura",
    description: "Rápido, com o contorno no lugar.",
    durationMinutes: 25,
    cleanupMinutes: 5,
    priceCents: 35_00,
  },
  {
    key: "sobrancelha",
    name: "Sobrancelha na navalha",
    description: "Limpeza e desenho natural.",
    durationMinutes: 15,
    cleanupMinutes: 5,
    priceCents: 20_00,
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
    key: "relaxamento",
    name: "Relaxamento",
    description: "Reduz o volume e solta os fios.",
    durationMinutes: 60,
    cleanupMinutes: 10,
    priceCents: 90_00,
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
    services: ["classico", "degrade", "combo", "raspado", "infantil", "platinado"],
    hours: [...days([1, 2, 3, 4, 5], 9, 18, [12, 13]), ...days([6], 9, 14)],
  },
  {
    name: "Bruna Sales",
    specialty: "Tesoura e corte infantil",
    services: ["classico", "degrade", "barba", "combo", "infantil", "relaxamento"],
    hours: [...days([2, 3, 4, 5], 10, 19, [13, 14]), ...days([6], 9, 17, [12, 13])],
  },
  {
    name: "Tadeu Lima",
    specialty: "Barba e navalha",
    services: ["classico", "barba", "combo", "sobrancelha"],
    hours: [...days([3, 4, 5, 6], 11, 20, [15, 16]), ...days([7, 1], 9, 14)],
  },
  {
    name: "Jorge Batista",
    specialty: "Corte clássico, desde 1998",
    services: ["classico", "barba", "combo", "raspado"],
    hours: [...days([1, 2, 3, 4, 5], 8, 17, [12, 13]), ...days([6], 8, 13)],
  },
  {
    name: "Lia Andrade",
    specialty: "Cachos, relaxamento e cor",
    services: ["degrade", "raspado", "sobrancelha", "relaxamento", "platinado"],
    hours: [...days([2, 3, 4, 5], 12, 21, [16, 17]), ...days([6], 10, 18, [13, 14])],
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

const firstNames = [
  ...["André", "Breno", "Cauã", "Davi", "Elias", "Fábio", "Gustavo", "Heitor", "Igor", "Jonas"],
  ...["Kauê", "Luan", "Murilo", "Nando", "Otávio", "Pedro", "Renan", "Samuel", "Téo", "Vicente"],
  ...["Wesley", "Yuri", "Alan", "Caetano", "Danilo", "Emanuel", "Félix", "Hugo", "Ivan", "Leandro"],
  ...["Aline", "Bianca", "Carolina", "Débora", "Fernanda", "Gabriela", "Helena", "Joana"],
  ...["Larissa", "Marta", "Natália", "Paula", "Rogério", "Sérgio", "Tânia", "Ulisses"],
  ...["Vanessa", "William", "Marcos", "Célia"],
];
const lastNames = [
  ...["Paiva", "Tavares", "Ribeiro", "Moraes", "Fontes", "Quintela", "Rocha", "Lemos"],
  ...["Brandão", "Pires", "Martins", "Azevedo", "Castro", "Vieira", "Reis", "Salles"],
  ...["Coelho", "Dias", "Guimarães", "Prado", "Araújo", "Campos", "Freitas", "Luz"],
  ...["Teles", "Braga", "Antunes", "Sampaio", "Porto", "Mota", "Nunes", "Duarte"],
  ...["Alves", "Sena", "Prates", "Lira", "Melo", "Rios", "Barreto", "Cardim"],
];
const children = ["Theo", "Bento", "Ravi", "Gael", "Noah", "Davi", "Enzo", "Caio", "Lucca", "Nina"];

/** Combina nomes e sobrenomes comuns sem repetir ninguém. Vale até 2.000 pessoas. */
const people = (count: number, from = 0) =>
  Array.from({ length: count }, (_, offset) => {
    const index = from + offset;
    const round = Math.floor(index / firstNames.length);
    const last = lastNames[(index * 7 + round) % lastNames.length]!;
    return `${firstNames[index % firstNames.length]!} ${last}`;
  });

/** A carteira de uma barbearia de bairro: cada cliente volta em umas três semanas. */
export const customers = people(900);

/** Quem marca o corte infantil é o responsável, com o nome da criança. */
export const parents = people(120, 900).map(
  (name, index) => `${name} (${children[(index * 3) % children.length]!})`,
);

/** Feriados nacionais de data fixa, em que a barbearia fecha. */
export const holidays = [
  ...["01-01", "04-21", "05-01", "09-07", "10-12", "11-02", "11-15", "11-20", "12-25"],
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
const phoneIndex = new Map([...customers, ...parents].map((name, index) => [name, index]));
/** O mesmo cliente tem sempre o mesmo número. */
export const demoPhone = (name: string) => {
  const index = phoneIndex.get(name)!;
  return `${DEMO_PHONE_PREFIX}9${10_000_000 + index * 1_373}`;
};
