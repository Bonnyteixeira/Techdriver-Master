import { Passageiro } from "../../../../services/passageiros.service";
import { ClienteFrequente, CanalAtendimento } from "../../../../services/central-atendimento-mock.service";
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

export interface MotoristaDespacho {
  id: string;
  nome: string;
  fotoUrl?: string | null;
  categoria: string;
  distanciaKm: number;
  tempoChegadaMin: number;
  avaliacao: number;
  veiculoId: string;
  veiculoDescricao: string;
}

export interface FormState {
  canal: CanalAtendimento;
  telefone: string;
  clienteNome: string;
  whatsapp: string;
  observacoesCliente: string;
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

  motoristaSelecionado: MotoristaDespacho | null;

  tipoAgendamento: "IMEDIATA" | "AGENDADA";
  dataAgendamento: string;
  horaAgendamento: string;

  convenioId: string | null;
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
  motoristaSelecionado: null,
  tipoAgendamento: "IMEDIATA",
  dataAgendamento: "",
  horaAgendamento: "",
  convenioId: null,
};
