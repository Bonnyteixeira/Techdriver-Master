import { api, comBanco, criarMasterE2E, mintarJwt, removerUsuario } from './helpers/api';

// Fumaça da infraestrutura e2e (Etapa 0): prova que a API real responde, que
// rota autenticada recusa sem token e que o JWT mintado localmente é aceito
// pela JwtStrategy (revalidação no banco). Os cenários de corrida (Pix,
// cartão, dinheiro, sem motorista, cancelamentos, no-show, retomada,
// finalização, estorno) entram aqui nas Etapas 2–7 e 9.
describe('e2e — fumaça da API real', () => {
  it('GET /health/live → 200', async () => {
    const r = await api('GET', '/health/live');
    expect(r.status).toBe(200);
    expect(r.body.status).toBe('ok');
  });

  it('GET /auth/me sem token → 401', async () => {
    const r = await api('GET', '/auth/me');
    expect(r.status).toBe(401);
  });

  it('GET /auth/me com JWT mintado de um MASTER_ADMIN (com MFA) → 200', async () => {
    const u = await criarMasterE2E();
    try {
      const r = await api('GET', '/auth/me', { token: mintarJwt(u) });
      expect(r.status).toBe(200);
    } finally {
      await removerUsuario(u.id);
    }
  });

  it('MASTER_ADMIN sem MFA é recusado mesmo com JWT válido (MFA_REQUIRED_ROLES) → 401', async () => {
    const u = await criarMasterE2E();
    try {
      await comBanco((db) => db.query(`UPDATE users SET mfa_enabled = false WHERE id = $1`, [u.id]));
      const r = await api('GET', '/auth/me', { token: mintarJwt(u) });
      expect(r.status).toBe(401);
    } finally {
      await removerUsuario(u.id);
    }
  });
});
