import { api } from '@core/api/axios';
import { Endpoints } from '@core/api/endpoints';
import type { MotoristaStatus } from '../services/motorista.service';

export type DocumentoContaStatus = 'PENDENTE' | 'APROVADO' | 'REPROVADO' | 'NAO_ENVIADO';

export interface DriverAccountStatusDto {
  motoristaId: string;
  status: MotoristaStatus;
  // RN-037 — só ATIVO entra no modo operacional (Home com Online, ofertas).
  operacional: boolean;
  // Cadastro feito pelo painel e ainda não completado no app → "Completar cadastro".
  cadastroIncompleto?: boolean;
  onlineStatus: 'ONLINE' | 'OFFLINE' | 'BUSY';
  motivo: string | null;
  pendencias: string[];
  documentos: Array<{ tipoDocumentoId: string; nome: string; obrigatorio: boolean; status: DocumentoContaStatus; motivoReprovacao: string | null }>;
  veiculoAtivo: boolean;
}

// P0-16 / TELA-05 — GET /motoristas/me/account-status (fonte única do
// bloqueio por status; o app nunca deduz isso localmente).
export async function fetchDriverAccountStatus(): Promise<DriverAccountStatusDto> {
  const { data } = await api.get(Endpoints.MOTORISTA_ME_ACCOUNT_STATUS);
  return data.data;
}

// Texto da tela DRIVER_ACCOUNT_STATUS por status do cadastro.
export function descreverStatusConta(status: MotoristaStatus): { titulo: string; descricao: string; tom: 'info' | 'alerta' | 'erro' } {
  switch (status) {
    case 'PENDENTE':
    case 'EM_ANALISE':
      return { titulo: 'Cadastro em análise', descricao: 'A franquia está conferindo seus dados e documentos. Você será avisado assim que o cadastro for aprovado.', tom: 'info' };
    case 'DOCUMENTACAO_PENDENTE':
    case 'AGUARDANDO_CORRECAO':
      return { titulo: 'Documentação pendente', descricao: 'Há documentos para enviar ou corrigir. Resolva as pendências abaixo para seguir com a análise.', tom: 'alerta' };
    case 'REPROVADO':
      return { titulo: 'Cadastro reprovado', descricao: 'Seu cadastro não foi aprovado pela franquia. Veja o motivo abaixo ou fale com o suporte.', tom: 'erro' };
    case 'SUSPENSO':
      return { titulo: 'Conta suspensa', descricao: 'Sua conta está temporariamente suspensa e não pode receber corridas.', tom: 'erro' };
    case 'BLOQUEADO':
      return { titulo: 'Conta bloqueada', descricao: 'Sua conta foi bloqueada. Fale com o suporte da franquia para entender os próximos passos.', tom: 'erro' };
    case 'INATIVO':
      return { titulo: 'Conta inativa', descricao: 'Sua conta está inativa. Fale com a franquia para reativá-la.', tom: 'alerta' };
    default:
      return { titulo: 'Conta ativa', descricao: 'Tudo certo — você já pode ficar online.', tom: 'info' };
  }
}

// F8-03 — o rótulo "Documentos" do perfil vinha do status do VEÍCULO
// (ATIVO → "Aprovado"). Agora resume os documentos obrigatórios de verdade.
export function resumirDocumentos(documentos: DriverAccountStatusDto['documentos']): string {
  const obrigatorios = documentos.filter((d) => d.obrigatorio);
  if (obrigatorios.length === 0) return 'Nenhum documento exigido';
  if (obrigatorios.some((d) => d.status === 'REPROVADO')) return 'Reprovado — reenviar';
  if (obrigatorios.some((d) => d.status === 'NAO_ENVIADO')) return 'Pendente de envio';
  if (obrigatorios.some((d) => d.status === 'PENDENTE')) return 'Em análise';
  return 'Aprovados';
}
