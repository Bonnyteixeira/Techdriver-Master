// P0-16 / TELA-05 / F8-03
jest.mock('@core/api/axios', () => ({ api: { get: jest.fn() } }));
jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'));

import { api } from '@core/api/axios';
import { useAppStore } from '@store/app.store';
import { descreverStatusConta, fetchDriverAccountStatus, resumirDocumentos } from './driverAccountStatus';

describe('P0-16 — estado online e situação da conta vêm do servidor', () => {
  it('o store nasce OFFLINE e sem situação de conta (antes: isOnline=true)', () => {
    expect(useAppStore.getState().isOnline).toBe(false);
    expect(useAppStore.getState().driverOperational).toBeNull();
  });

  it('consulta GET /motoristas/me/account-status', async () => {
    (api.get as jest.Mock).mockResolvedValue({ data: { data: { operacional: false, status: 'SUSPENSO' } } });
    const r = await fetchDriverAccountStatus();
    expect(api.get).toHaveBeenCalledWith('/motoristas/me/account-status');
    expect(r.operacional).toBe(false);
  });
});

describe('TELA-05 — textos por status', () => {
  it.each(['PENDENTE', 'EM_ANALISE', 'DOCUMENTACAO_PENDENTE', 'AGUARDANDO_CORRECAO', 'REPROVADO', 'SUSPENSO', 'BLOQUEADO', 'INATIVO'] as const)(
    '%s tem título próprio (nunca "Conta ativa")', (st) => {
      expect(descreverStatusConta(st).titulo).not.toBe('Conta ativa');
    },
  );
  it('SUSPENSO e BLOQUEADO são tom de erro', () => {
    expect(descreverStatusConta('SUSPENSO').tom).toBe('erro');
    expect(descreverStatusConta('BLOQUEADO').tom).toBe('erro');
  });
});

describe('F8-03 — rótulo "Documentos" vem dos documentos, não do veículo', () => {
  const doc = (status: any, obrigatorio = true) => ({ tipoDocumentoId: Math.random().toString(), nome: 'X', obrigatorio, status, motivoReprovacao: null });
  it('todos obrigatórios aprovados', () => expect(resumirDocumentos([doc('APROVADO'), doc('NAO_ENVIADO', false)])).toBe('Aprovados'));
  it('algum reprovado', () => expect(resumirDocumentos([doc('APROVADO'), doc('REPROVADO')])).toBe('Reprovado — reenviar'));
  it('algum não enviado', () => expect(resumirDocumentos([doc('NAO_ENVIADO')])).toBe('Pendente de envio'));
  it('algum em análise', () => expect(resumirDocumentos([doc('PENDENTE'), doc('APROVADO')])).toBe('Em análise'));
  it('nenhum exigido', () => expect(resumirDocumentos([])).toBe('Nenhum documento exigido'));
});
