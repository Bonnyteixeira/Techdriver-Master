import { api } from '@core/api/axios';
import { Endpoints } from '@core/api/endpoints';
import { maskCEP, maskCPF, maskPhone } from '@shared/utils/masks';
import { AddressData, BankingData, CnhCategoria, PersonalData, Sexo, TipoChavePix, TipoContaBancaria } from './types/driverRegistration.types';

// "Completar cadastro" — motorista cadastrado pelo PAINEL (entrou com senha
// temporária). GET /drivers/register/completar devolve o que a franquia já
// preencheu; o wizard de cadastro abre com esses dados e o motorista completa
// o que falta. O envio final (POST) atualiza o MESMO cadastro no backend.
export interface CompletarCadastroMotoristaDto {
  incompleto: boolean;
  tenantId: string;
  telefoneVerificado: boolean;
  temFoto: boolean;
  dados: {
    name: string; email: string; phone: string | null; cpf: string | null; birthDate: string | null; sexo: Sexo | null;
    cnhNumero: string | null; cnhCategoria: CnhCategoria | null; cnhValidade: string | null;
    zipCode: string | null; country: string | null; address: string | null; addressNumber: string | null;
    addressComplement: string | null; neighborhood: string | null; city: string | null; state: string | null;
    pixKeyType: TipoChavePix | null; pixKeyValue: string | null;
    bank: string | null; agency: string | null; account: string | null; accountType: TipoContaBancaria | null;
  };
  veiculo: { placa: string; marca: string; modelo: string } | null;
  documentosEntregues: string[];
}

export async function fetchCompletarCadastro(): Promise<CompletarCadastroMotoristaDto> {
  const { data } = await api.get(Endpoints.DRIVER_REGISTER_COMPLETAR);
  return data.data;
}

// 'YYYY-MM-DD' → 'dd/mm/aaaa' (formato dos campos de data do wizard).
export function isoParaBr(iso: string | null | undefined): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso ?? '');
  return m ? `${m[3]}/${m[2]}/${m[1]}` : '';
}

// Dados do servidor → rascunho do wizard (máscaras do app aplicadas).
export function rascunhoDoCompletar(dto: CompletarCadastroMotoristaDto): { personal: PersonalData; address: AddressData; banking: BankingData } {
  const d = dto.dados;
  const [nome, ...sobrenome] = String(d.name ?? '').trim().split(/\s+/);
  return {
    personal: {
      name: nome ?? '', lastName: sobrenome.join(' '), email: d.email ?? '',
      phone: d.phone ? maskPhone(d.phone) : '', cpf: d.cpf ? maskCPF(d.cpf) : '',
      birthDate: isoParaBr(d.birthDate), sexo: d.sexo,
      cnhNumero: d.cnhNumero ? String(d.cnhNumero).replace(/\D/g, '').slice(0, 11) : '',
      cnhCategoria: d.cnhCategoria, cnhValidade: isoParaBr(d.cnhValidade),
    },
    address: {
      zipCode: d.zipCode ? maskCEP(d.zipCode) : '', country: d.country ?? '', address: d.address ?? '',
      addressNumber: d.addressNumber ?? '', addressComplement: d.addressComplement ?? '',
      neighborhood: d.neighborhood ?? '', city: d.city ?? '', state: d.state ?? '',
    },
    banking: {
      bank: d.bank ?? '', agency: d.agency ?? '', account: d.account ?? '', accountType: d.accountType,
      pixKeyType: d.pixKeyType, pixKeyValue: d.pixKeyValue ?? '',
    },
  };
}
