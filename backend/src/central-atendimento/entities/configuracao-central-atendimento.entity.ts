import { Entity, Column, PrimaryColumn, UpdateDateColumn } from 'typeorm';

// Uma linha por tenant (PK = tenant_id). Só campos com EFEITO real na UI/fluxo
// (auditoria A-A4 removeu os decorativos: despachoAutomatico e
// tempoMaximoAceitacao pertencem ao DispatchService, não à Central).
@Entity('configuracoes_central_atendimento')
export class ConfiguracaoCentralAtendimento {
  @PrimaryColumn({ name: 'tenant_id', type: 'uuid' })
  tenantId: string;

  // Controlam quais canais o operador pode escolher em "Nova Solicitação".
  @Column({ name: 'permitir_telefone', default: true })
  permitirTelefone: boolean;

  @Column({ name: 'permitir_whatsapp', default: true })
  permitirWhatsapp: boolean;

  // Controla a aba "Corrida Agendada" no card de Agendamento.
  @Column({ name: 'permitir_agendamento', default: true })
  permitirAgendamento: boolean;

  // Ao concluir a solicitação, cria automaticamente um ClienteFrequente se
  // ainda não existir um para aquele telefone no tenant.
  @Column({ name: 'cadastro_automatico_cliente', default: true })
  cadastroAutomaticoCliente: boolean;

  // Exibe o painel "Cliente encontrado" com a última corrida do passageiro.
  @Column({ name: 'historico_enderecos', default: true })
  historicoEnderecos: boolean;

  // Exibe os endereços favoritos do cliente frequente no card do passageiro.
  @Column({ name: 'enderecos_favoritos', default: true })
  enderecosFavoritos: boolean;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
