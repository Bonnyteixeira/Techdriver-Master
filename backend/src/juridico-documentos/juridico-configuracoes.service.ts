import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { JuridicoConfiguracao } from './entities/juridico-configuracao.entity';
import { UpdateJuridicoConfiguracaoDto } from './dto/update-juridico-configuracao.dto';
import { AuditLogsService } from '../audit-logs/audit-logs.service';

const DEFAULTS: Omit<JuridicoConfiguracao, 'id' | 'tenantId' | 'createdAt' | 'updatedAt'> = {
  alerta90Dias: true, alerta60Dias: true, alerta30Dias: true, alerta15Dias: true, alerta7Dias: true,
  uploadTamanhoMaximoMb: 10, uploadTiposPermitidos: 'PDF, JPG, PNG', retencaoArquivosDias: 1825,
};

@Injectable()
export class JuridicoConfiguracoesService {
  constructor(
    @InjectRepository(JuridicoConfiguracao) private readonly repo: Repository<JuridicoConfiguracao>,
    private readonly auditLogsService: AuditLogsService,
  ) {}

  // Computada sob demanda no primeiro acesso (mesmo padrão já usado no resto
  // do projeto pra configuração com default — nunca precisa de seed).
  async get(tenantId: string): Promise<JuridicoConfiguracao> {
    const existente = await this.repo.findOne({ where: { tenantId } });
    if (existente) return existente;
    return { id: '', tenantId, ...DEFAULTS, createdAt: new Date(), updatedAt: new Date() };
  }

  async update(tenantId: string, dto: UpdateJuridicoConfiguracaoDto, userId?: string): Promise<JuridicoConfiguracao> {
    let atual = await this.repo.findOne({ where: { tenantId } });
    if (!atual) {
      atual = await this.repo.save(this.repo.create({ tenantId, ...DEFAULTS, ...dto }));
    } else {
      await this.repo.update(atual.id, dto);
      atual = await this.repo.findOne({ where: { tenantId } }) as JuridicoConfiguracao;
    }
    void this.auditLogsService.log({
      tenantId, userId, action: 'JURIDICO_CONFIGURACOES_EDICAO', resource: 'juridico_configuracoes', resourceId: atual.id,
      metadata: { alterado: Object.keys(dto) },
    });
    return atual;
  }

  // Janela real usada por calcularStatusVencimento — a mais ampla das
  // habilitadas (mesmo raciocínio que já estava documentado no protótipo
  // local, agora com efeito de verdade). 0 = nenhum alerta habilitado.
  async janelaVencimentoDias(tenantId: string): Promise<number> {
    const cfg = await this.get(tenantId);
    if (cfg.alerta90Dias) return 90;
    if (cfg.alerta60Dias) return 60;
    if (cfg.alerta30Dias) return 30;
    if (cfg.alerta15Dias) return 15;
    if (cfg.alerta7Dias) return 7;
    return 0;
  }
}
