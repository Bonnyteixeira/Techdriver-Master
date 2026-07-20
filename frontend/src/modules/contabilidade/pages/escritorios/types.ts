import { PermissoesState, permissoesVazias } from "../../../../services/recursos-humanos-mock.service";

export interface FormState {
  razaoSocial: string;
  nomeFantasia: string;
  cnpj: string;
  inscricaoEstadual: string;
  inscricaoMunicipal: string;
  dataFundacao: string;

  telefoneComercial: string;
  whatsapp: string;
  emailPrincipal: string;

  cep: string;
  logradouro: string;
  numero: string;
  complemento: string;
  bairro: string;
  cidade: string;
  estado: string;

  responsavelNome: string;
  responsavelCpf: string;
  responsavelCrc: string;
  responsavelTelefone: string;
  responsavelWhatsapp: string;
  responsavelEmail: string;

  franquiasVinculadas: string[];

  possuiAcesso: boolean;
  emailAcesso: string;
  login: string;
  perfilAcesso: string;
  senhaModo: "AUTO" | "MANUAL";
  senhaManual: string;

  permissoes: PermissoesState;
  status: "ATIVO" | "INATIVO";
}

export const FORM_VAZIO: FormState = {
  razaoSocial: "", nomeFantasia: "", cnpj: "", inscricaoEstadual: "", inscricaoMunicipal: "", dataFundacao: "",
  telefoneComercial: "", whatsapp: "", emailPrincipal: "",
  cep: "", logradouro: "", numero: "", complemento: "", bairro: "", cidade: "", estado: "",
  responsavelNome: "", responsavelCpf: "", responsavelCrc: "", responsavelTelefone: "", responsavelWhatsapp: "", responsavelEmail: "",
  franquiasVinculadas: [],
  possuiAcesso: false, emailAcesso: "", login: "", perfilAcesso: "", senhaModo: "AUTO", senhaManual: "",
  permissoes: permissoesVazias(),
  status: "ATIVO",
};
