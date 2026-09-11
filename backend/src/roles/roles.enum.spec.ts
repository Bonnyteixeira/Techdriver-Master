import { Role, ADMIN_ROLES, MASTER_ROLES } from './roles.enum';

// RBAC Closure Audit — item 1 §10: o enum de papéis não pode mais conter os
// valores legados removidos da plataforma. Guarda de regressão: qualquer
// reintrodução de SUPERVISOR/OPERATOR/FINANCIAL/SUPPORT quebra aqui.
// GATE 7: + CONTADOR (escritório de contabilidade externo — só aceito nas
// rotas de leitura de accounting.controller; migr. 1700000124000).
// Remediação Central de Atendimento (2026-09): + ATTENDANT (operador da Central,
// escopo de franquia — só aceito no central-atendimento.controller;
// migr. 1700000149000).
describe('Role enum — limpeza definitiva (item 1 §10)', () => {
  const CANONICO = [
    'MASTER_ADMIN', 'SUPER_ADMIN', 'FINANCIAL_ADMIN', 'SUPPORT_ADMIN', 'AUDITOR_ADMIN',
    'TENANT_ADMIN', 'MANAGER', 'FRANCHISEE', 'CONTADOR', 'ATTENDANT', 'DRIVER', 'PASSENGER',
  ];
  const LEGADOS_REMOVIDOS = ['SUPERVISOR', 'OPERATOR', 'FINANCIAL', 'SUPPORT'];

  it('contém exatamente os 12 papéis canônicos', () => {
    expect(Object.values(Role).sort()).toEqual([...CANONICO].sort());
  });

  it('não contém nenhum papel legado', () => {
    for (const legado of LEGADOS_REMOVIDOS) {
      expect(Object.values(Role)).not.toContain(legado);
      expect((Role as Record<string, string>)[legado]).toBeUndefined();
    }
  });

  it('SUPPORT (legado) é diferente de SUPPORT_ADMIN (canônico) — não confundir', () => {
    expect(Role.SUPPORT_ADMIN).toBe('SUPPORT_ADMIN');
    expect(Object.values(Role)).not.toContain('SUPPORT');
  });

  it('ADMIN_ROLES e MASTER_ROLES só referenciam papéis canônicos', () => {
    for (const r of [...ADMIN_ROLES, ...MASTER_ROLES]) {
      expect(CANONICO).toContain(r);
    }
  });
});
