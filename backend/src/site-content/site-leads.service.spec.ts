import { NotFoundException } from '@nestjs/common';
import { SiteLeadsService } from './site-leads.service';
import { SiteLeadTipo } from './entities/site-lead.entity';

function montar() {
  const repo = {
    create: jest.fn((v) => v),
    save: jest.fn(async (v) => v),
    delete: jest.fn(async () => ({ affected: 0 })),
  };
  const audit = { log: jest.fn(async () => undefined) };
  return { svc: new SiteLeadsService(repo as any, audit as any), repo, audit };
}

describe('SiteLeadsService', () => {
  it('grava o lead do formulário com UF em maiúscula e campos vazios como null', async () => {
    const { svc, repo } = montar();
    await svc.receber({ tipo: SiteLeadTipo.FRANQUIA, nome: 'Fulano', email: '', telefone: '(17) 99999-0000', estado: 'sp', estadoInteresse: 'mg' });
    const salvo = repo.save.mock.calls[0][0];
    expect(salvo).toMatchObject({ tipo: 'FRANQUIA', nome: 'Fulano', email: null, estado: 'SP', estadoInteresse: 'MG', dados: null });
  });

  it('campo-isca preenchido (robô): responde sucesso sem gravar nada', async () => {
    const { svc, repo } = montar();
    await svc.receber({ tipo: SiteLeadTipo.CONTATO, nome: 'Bot', website: 'http://spam' });
    expect(repo.save).not.toHaveBeenCalled();
  });

  it('`dados` extras: só strings, chaves simples, no máximo 15 campos de até 300 caracteres', async () => {
    const { svc, repo } = montar();
    const dados: Record<string, any> = { cep: '15800-000', capital: 'x'.repeat(500), 'chave-invalida': 'x', numero: 10 };
    for (let i = 0; i < 30; i++) dados[`campo${String.fromCharCode(97 + (i % 26))}${i < 26 ? '' : 'z'}`] = 'v';
    await svc.receber({ tipo: SiteLeadTipo.CONTATO, nome: 'Fulana', dados });
    const salvo = repo.save.mock.calls[0][0].dados;
    expect(Object.keys(salvo).length).toBeLessThanOrEqual(15);
    expect(salvo.capital).toHaveLength(300);
    expect(salvo['chave-invalida']).toBeUndefined();
    expect(salvo.numero).toBeUndefined();
  });

  it('excluir lead inexistente → 404; excluir registra só o fato na auditoria', async () => {
    const { svc, repo, audit } = montar();
    await expect(svc.remover('x', 'u1')).rejects.toBeInstanceOf(NotFoundException);
    repo.delete.mockResolvedValueOnce({ affected: 1 });
    await svc.remover('l1', 'u1');
    expect(audit.log).toHaveBeenCalledWith({ userId: 'u1', action: 'SITE_LEAD_EXCLUIDO', resource: 'site_leads', resourceId: 'l1' });
  });
});
