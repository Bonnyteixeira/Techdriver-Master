import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { SiteLead, SiteLeadStatus, SiteLeadTipo } from './entities/site-lead.entity';
import { CriarSiteLeadDto } from './dto/criar-site-lead.dto';
import { AuditLogsService } from '../audit-logs/audit-logs.service';

@Injectable()
export class SiteLeadsService {
  constructor(
    @InjectRepository(SiteLead) private readonly repo: Repository<SiteLead>,
    private readonly audit: AuditLogsService,
  ) {}

  /** Envio público do formulário. `website` é o campo-isca: humano não vê, robô preenche. */
  async receber(dto: CriarSiteLeadDto): Promise<void> {
    if (dto.website) return; // robô — finge sucesso, não grava nada
    // Só strings, no máximo 15 campos curtos — o resto é descartado.
    const dados = Object.fromEntries(
      Object.entries(dto.dados ?? {})
        .filter(([k, v]) => /^[a-zA-Z]{1,40}$/.test(k) && typeof v === 'string' && v.trim())
        .slice(0, 15)
        .map(([k, v]) => [k, v.trim().slice(0, 300)]),
    );
    await this.repo.save(this.repo.create({
      tipo: dto.tipo,
      nome: dto.nome,
      email: dto.email || null,
      telefone: dto.telefone || null,
      cidade: dto.cidade || null,
      estado: dto.estado ? dto.estado.toUpperCase() : null,
      interesse: dto.interesse || null,
      cidadeInteresse: dto.cidadeInteresse || null,
      estadoInteresse: dto.estadoInteresse ? dto.estadoInteresse.toUpperCase() : null,
      mensagem: dto.mensagem || null,
      dados: Object.keys(dados).length ? dados : null,
      pagina: dto.pagina || null,
    }));
  }

  listar(filtros: { tipo?: SiteLeadTipo; status?: SiteLeadStatus }) {
    return this.repo.find({
      where: { ...(filtros.tipo ? { tipo: filtros.tipo } : {}), ...(filtros.status ? { status: filtros.status } : {}) },
      order: { createdAt: 'DESC' },
      take: 500,
    });
  }

  async resumo() {
    const [total, naoLidos] = await Promise.all([this.repo.count(), this.repo.count({ where: { lido: false } })]);
    return { total, naoLidos };
  }

  async atualizar(id: string, patch: { status?: SiteLeadStatus; lido?: boolean }, userId?: string) {
    const lead = await this.repo.findOne({ where: { id } });
    if (!lead) throw new NotFoundException('Lead não encontrado.');
    if (patch.status) lead.status = patch.status;
    if (patch.lido !== undefined) lead.lido = patch.lido;
    const salvo = await this.repo.save(lead);
    if (patch.status) {
      void this.audit.log({ userId, action: 'SITE_LEAD_STATUS', resource: 'site_leads', resourceId: id, metadata: { status: patch.status } });
    }
    return salvo;
  }

  /** Exclusão definitiva (pedido do titular — LGPD art. 18, VI). A trilha guarda só o fato, sem os dados. */
  async remover(id: string, userId?: string): Promise<void> {
    const r = await this.repo.delete(id);
    if (!r.affected) throw new NotFoundException('Lead não encontrado.');
    void this.audit.log({ userId, action: 'SITE_LEAD_EXCLUIDO', resource: 'site_leads', resourceId: id });
  }
}
