// DADOS DE EXEMPLO da Central de Atendimento — gerador PURO (não grava nada).
// Enquanto o módulo não tem backend real, o `central-atendimento-mock.service.ts`
// usa isto como fallback: quando não há nenhum registro real para o tenant, as
// telas (Dashboard, Histórico, Clientes Frequentes, Convênios) exibem estes
// dados de exemplo — sem botão, sem localStorage — só para avaliação visual.
//
// É determinístico por tenant (mesma seed → mesmos dados). Assim que existir
// um atendimento/cliente/convênio real, o fallback deixa de ser usado.

import type { AtendimentoManual, ClienteFrequente, Convenio } from "./central-atendimento-mock.service";

const CANAIS: AtendimentoManual["canal"][] = ["TELEFONE", "TELEFONE", "TELEFONE", "WHATSAPP", "WHATSAPP", "CONVENIO"];
const CATEGORIAS = ["Econômico", "Econômico", "Econômico", "Executivo", "Executivo", "Moto", "SUV", "Van"];
const OPERADORES = ["Ana Paula", "Bruno Dias", "Carla Menezes", "Diego Rocha"];
const PRIMEIROS = ["Marcos", "Juliana", "Ricardo", "Fernanda", "Paulo", "Beatriz", "Rafael", "Camila", "Gustavo", "Larissa", "Thiago", "Patrícia", "André", "Vanessa", "Rodrigo", "Aline"];
const SOBRENOMES = ["Silva", "Souza", "Oliveira", "Santos", "Pereira", "Lima", "Carvalho", "Ferreira", "Almeida", "Gomes", "Ribeiro", "Martins"];
const BAIRROS = ["Centro", "Jardim das Flores", "Vila Nova", "Boa Vista", "Santa Mônica", "Alto da Colina", "Parque Industrial", "Cidade Alta"];

const pick = <T,>(arr: T[], i: number): T => arr[((i % arr.length) + arr.length) % arr.length];
function rng(seed: number): () => number {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

export interface DadosDemoAtendimento {
  atendimentos: AtendimentoManual[];
  clientes: ClienteFrequente[];
  convenios: Convenio[];
}

const cache = new Map<string, DadosDemoAtendimento>();

/** Gera (memoizado) os dados de exemplo de um tenant. Não persiste nada. */
export function gerarAtendimentoDemo(tenantId: string): DadosDemoAtendimento {
  const key = tenantId || "rede";
  const emCache = cache.get(key);
  if (emCache) return emCache;

  const seedStr = key;
  const rand = rng(0x5eed ^ (seedStr.length << 8) ^ (seedStr.charCodeAt(0) || 1) ^ (seedStr.charCodeAt(seedStr.length - 1) || 7));
  const agora = Date.now();
  const DIA = 86_400_000;
  const tag = (seedStr.replace(/[^a-z0-9]/gi, "").slice(0, 8) || "rede");

  const atendimentos: AtendimentoManual[] = [];
  for (let d = 0; d < 90; d++) {
    const base = d < 7 ? 3 : d < 30 ? 2 : 1;
    const qtd = d < 30 ? Math.max(1, Math.round(base * (0.5 + rand()))) : Math.max(0, Math.round(base * (0.3 + rand())));
    for (let k = 0; k < qtd; k++) {
      const idx = atendimentos.length;
      const canal = pick(CANAIS, Math.floor(rand() * 97) + idx);
      const ddd = 11 + Math.floor(rand() * 88);
      const hora = 6 + Math.floor(rand() * 16);
      atendimentos.push({
        id: `demo-atend-${tag}-${idx}`,
        corridaId: `demo-corrida-${tag}-${idx}`,
        tenantId,
        canal,
        operadorNome: pick(OPERADORES, idx),
        clienteNome: `${pick(PRIMEIROS, Math.floor(rand() * 131) + idx)} ${pick(SOBRENOMES, Math.floor(rand() * 71) + idx)}`,
        clienteTelefone: `(${ddd}) 9${1000 + Math.floor(rand() * 8999)}-${1000 + Math.floor(rand() * 8999)}`,
        convenioId: canal === "CONVENIO" ? `demo-convenio-${tag}-${idx % 5}` : null,
        categoriaNome: pick(CATEGORIAS, Math.floor(rand() * 53) + idx),
        valorEstimado: Math.round((12 + rand() * 68) * 100) / 100,
        criadoEm: new Date(agora - d * DIA - hora * 3_600_000 - Math.floor(rand() * 3_500_000)).toISOString(),
      });
    }
  }

  const clientes: ClienteFrequente[] = Array.from({ length: 8 }).map((_, i) => {
    const ddd = 11 + Math.floor(rand() * 88);
    return {
      id: `demo-cliente-${tag}-${i}`,
      tenantId,
      nome: `${pick(PRIMEIROS, i * 3 + 1)} ${pick(SOBRENOMES, i * 2 + 3)}`,
      telefone: `(${ddd}) 9${1000 + Math.floor(rand() * 8999)}-${1000 + Math.floor(rand() * 8999)}`,
      whatsapp: i % 2 === 0 ? `(${ddd}) 9${1000 + Math.floor(rand() * 8999)}-${1000 + Math.floor(rand() * 8999)}` : undefined,
      enderecoPrincipal: `Rua ${pick(SOBRENOMES, i + 5)}, ${100 + i * 37} — ${pick(BAIRROS, i)}`,
      enderecoSecundario: i % 3 === 0 ? `Av. Central, ${200 + i * 11} — ${pick(BAIRROS, i + 2)}` : undefined,
      observacoes: i % 4 === 0 ? "Prefere motorista do mesmo gênero." : undefined,
      passageiroId: null,
      criadoEm: new Date(agora - (30 + i * 4) * DIA).toISOString(),
    };
  });

  const EMPRESAS = [
    { rz: "Clínica Vida Plena LTDA", nf: "Clínica Vida Plena", resp: "Dra. Helena Prado" },
    { rz: "Hotel Mirante S/A", nf: "Hotel Mirante", resp: "Sr. Otávio Nunes" },
    { rz: "Construtora Alpha EIRELI", nf: "Construtora Alpha", resp: "Eng. Marcelo Reis" },
    { rz: "Laboratório Bio Análise LTDA", nf: "Lab Bio Análise", resp: "Sra. Renata Aguiar" },
    { rz: "Escritório Contábil Números LTDA", nf: "Contábil Números", resp: "Sr. Paulo Tavares" },
  ];
  const convenios: Convenio[] = EMPRESAS.map((e, i) => ({
    id: `demo-convenio-${tag}-${i}`,
    tenantId,
    razaoSocial: e.rz,
    nomeFantasia: e.nf,
    cnpj: `${10 + Math.floor(rand() * 89)}.${100 + Math.floor(rand() * 899)}.${100 + Math.floor(rand() * 899)}/0001-${10 + Math.floor(rand() * 89)}`,
    responsavel: e.resp,
    telefone: `(${11 + Math.floor(rand() * 88)}) 3${100 + Math.floor(rand() * 899)}-${1000 + Math.floor(rand() * 8999)}`,
    email: `contato@${e.nf.toLowerCase().replace(/[^a-z]+/g, "")}.com.br`,
    observacoes: i % 2 === 0 ? "Faturamento mensal consolidado." : undefined,
    ativo: i !== 4,
    criadoEm: new Date(agora - (60 + i * 7) * DIA).toISOString(),
  }));

  const dados: DadosDemoAtendimento = { atendimentos, clientes, convenios };
  cache.set(key, dados);
  return dados;
}
