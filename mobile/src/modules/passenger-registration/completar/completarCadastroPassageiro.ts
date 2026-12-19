import { api } from '@core/api/axios';
import { Endpoints } from '@core/api/endpoints';

// "Completar cadastro" do passageiro criado pelo PAINEL (entrou com senha
// temporária). O backend diz o que falta (CPF, nascimento, endereço,
// confirmação do telefone) e devolve o que a franquia já preencheu.
export interface CompletarCadastroPassageiroDto {
  incompleto: boolean;
  faltando: string[];
  tenantId: string;
  telefoneVerificado: boolean;
  temFoto: boolean;
  temContatoEmergencia: boolean;
  dados: {
    name: string; lastName: string; email: string; phone: string | null; cpf: string | null; birthDate: string | null;
    zipCode: string | null; country: string | null; address: string | null; addressNumber: string | null;
    addressComplement: string | null; neighborhood: string | null; city: string | null; state: string | null;
  };
}

export interface CompletarCadastroPassageiroBody {
  name: string; lastName: string; phone: string; phoneVerificationToken?: string;
  cpf: string; birthDate: string;
  zipCode: string; country?: string; address: string; addressNumber: string; addressComplement?: string;
  neighborhood: string; city: string; state: string;
  selfieBase64?: string;
  emergencyContact?: { nome: string; parentesco: string; telefone: string };
}

export async function fetchCompletarCadastroPassageiro(): Promise<CompletarCadastroPassageiroDto> {
  const { data } = await api.get(Endpoints.PASSENGER_REGISTER_COMPLETAR);
  return data.data;
}

export async function enviarCompletarCadastroPassageiro(body: CompletarCadastroPassageiroBody): Promise<void> {
  await api.post(Endpoints.PASSENGER_REGISTER_COMPLETAR, body);
}
