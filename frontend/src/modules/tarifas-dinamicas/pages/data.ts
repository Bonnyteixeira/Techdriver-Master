export type DiaSemana =
  | 'Segunda-feira'
  | 'Terça-feira'
  | 'Quarta-feira'
  | 'Quinta-feira'
  | 'Sexta-feira'
  | 'Sábado'
  | 'Domingo';

export const DIAS_SEMANA: DiaSemana[] = [
  'Segunda-feira',
  'Terça-feira',
  'Quarta-feira',
  'Quinta-feira',
  'Sexta-feira',
  'Sábado',
  'Domingo',
];

export interface FaixaHoraria {
  id: string;
  horaInicio: string;
  horaFim: string;
  percentual: number;
}

export type TipoAplicacao = 'Todas' | 'Especificas';

export interface RegraTarifaDinamica {
  id: string;
  nome: string;
  descricao: string;
  status: 'Ativo' | 'Inativo';
  dias: DiaSemana[];
  horarios: FaixaHoraria[];
  aplicacao: TipoAplicacao;
  categoriasIds: string[];
  createdAt: string;
  updatedAt: string;
}

const STORAGE_KEY = 'techdriver-tarifas-dinamicas';

function seed(): RegraTarifaDinamica[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'rgr-001',
      nome: 'Pico Manhã',
      descricao: 'Acréscimo aplicado durante o horário de maior demanda pela manhã.',
      status: 'Ativo',
      dias: ['Segunda-feira', 'Terça-feira', 'Quarta-feira'],
      horarios: [
        { id: 'h1', horaInicio: '06:00', horaFim: '08:00', percentual: 20 },
        { id: 'h2', horaInicio: '17:00', horaFim: '19:00', percentual: 30 },
      ],
      aplicacao: 'Todas',
      categoriasIds: [],
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'rgr-002',
      nome: 'Pico Sexta Noite',
      descricao: 'Acréscimo aplicado durante horários de maior demanda na sexta à noite.',
      status: 'Ativo',
      dias: ['Sexta-feira'],
      horarios: [{ id: 'h3', horaInicio: '22:00', horaFim: '23:59', percentual: 15 }],
      aplicacao: 'Especificas',
      categoriasIds: [],
      createdAt: now,
      updatedAt: now,
    },
  ];
}

function save(rules: RegraTarifaDinamica[]) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(rules));
}

function load(): RegraTarifaDinamica[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    /* ignora storage corrompido */
  }
  const initial = seed();
  save(initial);
  return initial;
}

export const tarifasDinamicasStore = {
  list(): RegraTarifaDinamica[] {
    return load();
  },

  get(id: string): RegraTarifaDinamica | undefined {
    return load().find((r) => r.id === id);
  },

  create(rule: Omit<RegraTarifaDinamica, 'id' | 'createdAt' | 'updatedAt'>): RegraTarifaDinamica {
    const rules = load();
    const now = new Date().toISOString();
    const created: RegraTarifaDinamica = { ...rule, id: `rgr-${Date.now()}`, createdAt: now, updatedAt: now };
    rules.unshift(created);
    save(rules);
    return created;
  },

  update(id: string, patch: Partial<RegraTarifaDinamica>): RegraTarifaDinamica | undefined {
    const rules = load();
    const idx = rules.findIndex((r) => r.id === id);
    if (idx === -1) return undefined;
    rules[idx] = { ...rules[idx], ...patch, updatedAt: new Date().toISOString() };
    save(rules);
    return rules[idx];
  },

  remove(id: string) {
    save(load().filter((r) => r.id !== id));
  },

  toggleActive(id: string): RegraTarifaDinamica | undefined {
    const rule = this.get(id);
    if (!rule) return undefined;
    return this.update(id, { status: rule.status === 'Ativo' ? 'Inativo' : 'Ativo' });
  },

  duplicate(id: string): RegraTarifaDinamica | undefined {
    const rule = this.get(id);
    if (!rule) return undefined;
    return this.create({
      nome: `${rule.nome} • Cópia`,
      descricao: rule.descricao,
      status: 'Inativo',
      dias: rule.dias,
      horarios: rule.horarios,
      aplicacao: rule.aplicacao,
      categoriasIds: rule.categoriasIds,
    });
  },
};

export function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function findOverlap(horarios: FaixaHoraria[]): string | null {
  const sorted = [...horarios].sort((a, b) => toMinutes(a.horaInicio) - toMinutes(b.horaInicio));
  for (let i = 0; i < sorted.length - 1; i++) {
    const atual = sorted[i];
    const proximo = sorted[i + 1];
    if (toMinutes(proximo.horaInicio) < toMinutes(atual.horaFim)) {
      return `Sobreposição de horários: ${atual.horaInicio}–${atual.horaFim} conflita com ${proximo.horaInicio}–${proximo.horaFim}.`;
    }
  }
  return null;
}
