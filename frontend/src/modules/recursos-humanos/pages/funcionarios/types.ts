import {
  SexoFuncionario, EstadoCivil, TipoVinculo, StatusFuncionario,
  PermissoesState, permissoesVazias,
} from "../../../../services/recursos-humanos-mock.service";

export interface FormState {
  foto: string | null;

  nome: string;
  cpf: string;
  rg: string;
  dataNascimento: string;
  sexo: SexoFuncionario | "";
  estadoCivil: EstadoCivil | "";

  telefone: string;
  celular: string;
  whatsapp: string;
  email: string;

  cep: string;
  rua: string;
  numero: string;
  complemento: string;
  bairro: string;
  cidade: string;
  estado: string;

  matricula: string;
  dataAdmissao: string;
  departamentoId: string;
  funcaoId: string;
  cargo: string;
  gestorResponsavelId: string;
  tipoVinculo: TipoVinculo;
  status: StatusFuncionario;

  possuiAcesso: boolean;
  emailAcesso: string;
  login: string;
  perfilAcesso: string;
  senhaModo: "AUTO" | "MANUAL";
  senhaManual: string;

  permissoes: PermissoesState;
}

export const FORM_VAZIO: FormState = {
  foto: null,
  nome: "", cpf: "", rg: "", dataNascimento: "", sexo: "", estadoCivil: "",
  telefone: "", celular: "", whatsapp: "", email: "",
  cep: "", rua: "", numero: "", complemento: "", bairro: "", cidade: "", estado: "",
  matricula: "", dataAdmissao: "", departamentoId: "", funcaoId: "", cargo: "", gestorResponsavelId: "",
  tipoVinculo: "CLT", status: "ATIVO",
  possuiAcesso: false, emailAcesso: "", login: "", perfilAcesso: "", senhaModo: "AUTO", senhaManual: "",
  permissoes: permissoesVazias(),
};
