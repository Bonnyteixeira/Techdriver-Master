import { motoristaAtendeElegibilidade, servicoBloqueiaDespachoIncompativel } from './custom-service-eligibility';
import { VeiculoCategoria } from '../veiculos/entities/veiculo.entity';

const agora = new Date('2026-09-15T12:00:00Z');

const servico = (compatibilidade: Record<string, unknown>, regras: Record<string, unknown> = {}) =>
  ({ config: { compatibilidade, regras } }) as any;

const motorista = (over: Partial<{ rating: number; createdAt: Date; aceitaPet: boolean }> = {}) =>
  ({ rating: 4.5, createdAt: new Date('2020-01-01T00:00:00Z'), aceitaPet: true, ...over }) as any;

describe('custom-service-eligibility (Gate Final — Achado C)', () => {
  it('sem critérios configurados, qualquer motorista/veículo passa', () => {
    expect(motoristaAtendeElegibilidade(servico({}), motorista(), null, false, agora)).toBe(true);
  });

  describe('avaliacaoMinima', () => {
    it('reprova motorista com rating abaixo do mínimo', () => {
      const s = servico({ avaliacaoMinima: 4.8 });
      expect(motoristaAtendeElegibilidade(s, motorista({ rating: 4.5 }), null, false, agora)).toBe(false);
    });
    it('aprova motorista com rating igual ou acima', () => {
      const s = servico({ avaliacaoMinima: 4.5 });
      expect(motoristaAtendeElegibilidade(s, motorista({ rating: 4.5 }), null, false, agora)).toBe(true);
      expect(motoristaAtendeElegibilidade(s, motorista({ rating: 4.9 }), null, false, agora)).toBe(true);
    });
  });

  describe('tempoPlataformaMeses', () => {
    it('reprova motorista cadastrado há menos tempo que o exigido', () => {
      const s = servico({ tempoPlataformaMeses: 12 });
      const recente = motorista({ createdAt: new Date('2026-08-01T00:00:00Z') }); // ~1.5 meses antes de `agora`
      expect(motoristaAtendeElegibilidade(s, recente, null, false, agora)).toBe(false);
    });
    it('aprova motorista com tempo de plataforma suficiente', () => {
      const s = servico({ tempoPlataformaMeses: 12 });
      const antigo = motorista({ createdAt: new Date('2024-01-01T00:00:00Z') });
      expect(motoristaAtendeElegibilidade(s, antigo, null, false, agora)).toBe(true);
    });
  });

  describe('documentacaoObrigatoria', () => {
    it('reprova motorista com documento vencido quando o serviço exige', () => {
      const s = servico({ documentacaoObrigatoria: true });
      expect(motoristaAtendeElegibilidade(s, motorista(), null, true, agora)).toBe(false);
    });
    it('não afeta motorista sem documento vencido', () => {
      const s = servico({ documentacaoObrigatoria: true });
      expect(motoristaAtendeElegibilidade(s, motorista(), null, false, agora)).toBe(true);
    });
    it('sem a exigência, documento vencido não é considerado', () => {
      const s = servico({ documentacaoObrigatoria: false });
      expect(motoristaAtendeElegibilidade(s, motorista(), null, true, agora)).toBe(true);
    });
  });

  describe('veiculosPermitidos / veiculosBloqueados (mapeamento parcial e honesto)', () => {
    it('SUV/MOTO/MINIVAN têm equivalente real e são aplicados', () => {
      const s = servico({ veiculosPermitidos: ['SUV'] });
      expect(motoristaAtendeElegibilidade(s, motorista(), { categoria: VeiculoCategoria.SUV }, false, agora)).toBe(true);
      expect(motoristaAtendeElegibilidade(s, motorista(), { categoria: VeiculoCategoria.ECONOMICO }, false, agora)).toBe(false);
      expect(motoristaAtendeElegibilidade(s, motorista(), null, false, agora)).toBe(false); // sem veículo ativo, lista exige um tipo
    });

    it('MINIVAN mapeia pra VeiculoCategoria.VAN', () => {
      const s = servico({ veiculosPermitidos: ['MINIVAN'] });
      expect(motoristaAtendeElegibilidade(s, motorista(), { categoria: VeiculoCategoria.VAN }, false, agora)).toBe(true);
    });

    it('SEDAN/UTILITARIO/COMPACTO sem carroceria informada caem no mapeamento parcial legado e não bloqueiam (critério não verificável, honesto)', () => {
      const s = servico({ veiculosPermitidos: ['SEDAN', 'UTILITARIO', 'COMPACTO'] });
      expect(motoristaAtendeElegibilidade(s, motorista(), { categoria: VeiculoCategoria.ECONOMICO }, false, agora)).toBe(true);
      // Missão Enterprise Gold: um motorista SEM NENHUM veículo ativo nunca
      // satisfaz uma lista de permitidos não-vazia — isso é distinto de "tem
      // veículo mas o tipo não é verificável" (caso acima, que passa). Antes
      // desta correção o código tratava os dois casos como equivalentes por
      // acidente (a lista inteira era não-mapeável); agora que carroceria
      // cobre os 6 tipos, o caso "sem veículo" precisa ser sempre reprovado.
      expect(motoristaAtendeElegibilidade(s, motorista(), null, false, agora)).toBe(false);
    });

    it('veiculosBloqueados exclui o tipo mapeado', () => {
      const s = servico({ veiculosBloqueados: ['MOTO'] });
      expect(motoristaAtendeElegibilidade(s, motorista(), { categoria: VeiculoCategoria.MOTO }, false, agora)).toBe(false);
      expect(motoristaAtendeElegibilidade(s, motorista(), { categoria: VeiculoCategoria.SUV }, false, agora)).toBe(true);
    });
  });

  describe('veiculosPermitidos / veiculosBloqueados via carroceria real (Missão Enterprise Gold — Achado C 6/6)', () => {
    it('SEDAN/UTILITARIO/COMPACTO agora têm equivalente real quando carroceria está informada', () => {
      const s = servico({ veiculosPermitidos: ['SEDAN'] });
      expect(motoristaAtendeElegibilidade(s, motorista(), { carroceria: 'SEDAN' }, false, agora)).toBe(true);
      expect(motoristaAtendeElegibilidade(s, motorista(), { carroceria: 'SUV' }, false, agora)).toBe(false);
    });
    it('COMPACTO/UTILITARIO também aplicam de verdade', () => {
      expect(motoristaAtendeElegibilidade(servico({ veiculosPermitidos: ['COMPACTO'] }), motorista(), { carroceria: 'COMPACTO' }, false, agora)).toBe(true);
      expect(motoristaAtendeElegibilidade(servico({ veiculosPermitidos: ['UTILITARIO'] }), motorista(), { carroceria: 'SEDAN' }, false, agora)).toBe(false);
    });
    it('veiculosBloqueados via carroceria exclui de verdade', () => {
      expect(motoristaAtendeElegibilidade(servico({ veiculosBloqueados: ['SEDAN'] }), motorista(), { carroceria: 'SEDAN' }, false, agora)).toBe(false);
      expect(motoristaAtendeElegibilidade(servico({ veiculosBloqueados: ['SEDAN'] }), motorista(), { carroceria: 'SUV' }, false, agora)).toBe(true);
    });
    it('carroceria tem prioridade sobre o mapeamento parcial por categoria comercial quando ambos existem', () => {
      // categoria comercial mapeada diria SUV permitido; carroceria real diz SEDAN — carroceria vence.
      const s = servico({ veiculosPermitidos: ['SUV'] });
      expect(motoristaAtendeElegibilidade(s, motorista(), { categoria: VeiculoCategoria.SUV, carroceria: 'SEDAN' }, false, agora)).toBe(false);
    });
    it('veículo sem carroceria informada (legado) cai pro mapeamento parcial já existente, nunca bloqueia por tipo não verificável', () => {
      const s = servico({ veiculosPermitidos: ['SEDAN'] });
      expect(motoristaAtendeElegibilidade(s, motorista(), { categoria: VeiculoCategoria.ECONOMICO, carroceria: null }, false, agora)).toBe(true);
    });
  });

  describe('aceitaPet (Missão Enterprise Gold — Achado C 6/6)', () => {
    it('reprova motorista que desligou aceitaPet quando o serviço exige', () => {
      const s = servico({ aceitaPet: true });
      expect(motoristaAtendeElegibilidade(s, motorista({ aceitaPet: false }), null, false, agora)).toBe(false);
    });
    it('aprova motorista com aceitaPet ligado (default)', () => {
      const s = servico({ aceitaPet: true });
      expect(motoristaAtendeElegibilidade(s, motorista({ aceitaPet: true }), null, false, agora)).toBe(true);
    });
    it('serviço sem exigência de pet não considera a preferência do motorista', () => {
      const s = servico({});
      expect(motoristaAtendeElegibilidade(s, motorista({ aceitaPet: false }), null, false, agora)).toBe(true);
    });
  });

  it('todos os critérios verificáveis precisam passar (AND)', () => {
    const s = servico({ avaliacaoMinima: 4.8, veiculosPermitidos: ['SUV'] });
    expect(motoristaAtendeElegibilidade(s, motorista({ rating: 4.9 }), { categoria: VeiculoCategoria.SUV }, false, agora)).toBe(true);
    expect(motoristaAtendeElegibilidade(s, motorista({ rating: 4.5 }), { categoria: VeiculoCategoria.SUV }, false, agora)).toBe(false);
    expect(motoristaAtendeElegibilidade(s, motorista({ rating: 4.9 }), { categoria: VeiculoCategoria.ECONOMICO }, false, agora)).toBe(false);
  });

  describe('servicoBloqueiaDespachoIncompativel (Achado C2)', () => {
    it('default (sem regras.bloquearDespachoIncompativel) é true', () => {
      expect(servicoBloqueiaDespachoIncompativel(servico({}))).toBe(true);
    });
    it('respeita false explícito', () => {
      expect(servicoBloqueiaDespachoIncompativel(servico({}, { bloquearDespachoIncompativel: false }))).toBe(false);
    });
  });
});
