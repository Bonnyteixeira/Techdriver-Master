import { Passageiro } from "../../../../services/passageiros.service";
import { CanalAtendimento, ClienteFrequente } from "../../../../services/central-atendimento.service";
import { PagamentoMetodo } from "../../../../services/corridas.service";

export interface EnderecoState {
  cep: string;
  endereco: string;
  numero: string;
  complemento: string;
  bairro: string;
  cidade: string;
  lat: number | null;
  lng: number | null;
}

export const ENDERECO_VAZIO: EnderecoState = {
  cep: "", endereco: "", numero: "", complemento: "", bairro: "", cidade: "", lat: null, lng: null,
};

export function enderecoCompleto(e: EnderecoState): string {
  const partes = [e.endereco, e.numero].filter(Boolean).join(", ");
  const resto = [e.bairro, e.cidade].filter(Boolean).join(" - ");
  return [partes, resto].filter(Boolean).join(", ");
}

export interface FormState {
  canal: CanalAtendimento;
  telefone: string;
  clienteNome: string;
  whatsapp: string;
  observacoesCliente: string;
  // Passageiro já com conta no app, casado pelo telefone (somente leitura — a
  // Central NUNCA cria passageiro sintético; o backend resolve/cria o avulso).
  passageiroExistente: Passageiro | null;
  clienteFrequente: ClienteFrequente | null;

  origem: EnderecoState;
  destino: EnderecoState;

  distanciaKm: number | null;
  duracaoMinutos: number | null;

  categoriaId: string;
  qtdPassageiros: number;
  observacoesCorrida: string;
  pagamentoMetodo: PagamentoMetodo;

  tipoAgendamento: "IMEDIATA" | "AGENDADA";
  dataAgendamento: string;
  horaAgendamento: string;
}

export const FORM_INICIAL: FormState = {
  canal: "TELEFONE",
  telefone: "",
  clienteNome: "",
  whatsapp: "",
  observacoesCliente: "",
  passageiroExistente: null,
  clienteFrequente: null,
  origem: ENDERECO_VAZIO,
  destino: ENDERECO_VAZIO,
  distanciaKm: null,
  duracaoMinutos: null,
  categoriaId: "",
  qtdPassageiros: 1,
  observacoesCorrida: "",
  pagamentoMetodo: "DINHEIRO",
  tipoAgendamento: "IMEDIATA",
  dataAgendamento: "",
  horaAgendamento: "",
};
