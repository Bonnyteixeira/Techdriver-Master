import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { CriarAtendimentoDto, TipoSolicitacao } from './central-atendimento.dto';
import { CanalAtendimento } from '../entities/atendimento.entity';

// GATE 7 FINAL HARDENING — fecha os 2 únicos ramos não exercitados do DTO
// (os `@ValidateIf` de dataAgendamento/horaAgendamento só rodam a validação
// interna quando tipo=AGENDADA) e prova mass-assignment fechado
// (forbidNonWhitelisted) num payload de escrita real do módulo.

const base = {
  canal: CanalAtendimento.TELEFONE,
  clienteNome: 'Maria Silva',
  clienteTelefone: '11988887777',
  categoriaId: '11111111-1111-4111-8111-111111111111',
  origemEndereco: 'Rua A, 100',
  origemLat: -23.5, origemLng: -46.6,
  destinoEndereco: 'Rua B, 200',
  destinoLat: -23.6, destinoLng: -46.7,
  tipo: TipoSolicitacao.IMEDIATA,
};

async function erros(payload: Record<string, unknown>): Promise<string[]> {
  const dto = plainToInstance(CriarAtendimentoDto, payload);
  const errs = await validate(dto, { whitelist: true, forbidNonWhitelisted: true });
  return errs.flatMap((e) => Object.values(e.constraints ?? {}));
}

describe('CriarAtendimentoDto — validação', () => {
  it('aceita um payload IMEDIATA válido, sem exigir dataAgendamento/horaAgendamento', async () => {
    expect(await erros(base)).toEqual([]);
  });

  it('tipo=AGENDADA exige dataAgendamento/horaAgendamento no formato certo', async () => {
    const out = await erros({ ...base, tipo: TipoSolicitacao.AGENDADA });
    expect(out).toContain('dataAgendamento deve ser YYYY-MM-DD');
    expect(out).toContain('horaAgendamento deve ser HH:mm');
  });

  it('tipo=AGENDADA com dataAgendamento/horaAgendamento válidos não gera erro', async () => {
    expect(await erros({
      ...base, tipo: TipoSolicitacao.AGENDADA, dataAgendamento: '2026-10-01', horaAgendamento: '08:30',
    })).toEqual([]);
  });

  it('tipo=IMEDIATA ignora dataAgendamento/horaAgendamento malformados (ValidateIf não roda)', async () => {
    expect(await erros({ ...base, dataAgendamento: 'nao-e-data', horaAgendamento: 'nao-e-hora' })).toEqual([]);
  });

  it('rejeita campo fora do DTO (mass assignment fechado)', async () => {
    const out = await erros({ ...base, isAdmin: true, tenantId: undefined, valorEstimado: 999999 });
    expect(out.join(' ')).toMatch(/property (isAdmin|valorEstimado) should not exist/);
  });
});
