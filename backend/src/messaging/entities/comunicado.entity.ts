import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn } from 'typeorm';

export enum CategoriaComunicado {
  ATUALIZACOES = 'Atualizações',
  OPERACOES = 'Operações',
  FINANCEIRO = 'Financeiro',
  MARKETING = 'Marketing',
  TECNOLOGIA = 'Tecnologia',
  TREINAMENTOS = 'Treinamentos',
  EXPANSAO = 'Expansão',
}

// P8 (hardening) — Central de Comunicação: "Comunicados oficiais" era uma
// tela de CRUD completa que aparentava produção real, mas nunca persistia no
// servidor (localStorage — achado da auditoria). `tenantId` nulo = comunicado
// da Matriz para toda a rede (mesmo padrão de HelpContent/DispatchSettings);
// não-nulo = comunicado interno de uma franquia específica.
@Entity('comunicados')
export class Comunicado {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'tenant_id', nullable: true })
  tenantId: string | null;

  @Column()
  titulo: string;

  @Column({ type: 'enum', enum: CategoriaComunicado })
  categoria: CategoriaComunicado;

  @Column({ type: 'text' })
  descricao: string;

  @Column({ name: 'imagem_url', nullable: true })
  imagemUrl: string | null;

  @Column({ name: 'anexo_url', type: 'text', nullable: true })
  anexoUrl: string | null;

  @Column({ name: 'anexo_nome', nullable: true })
  anexoNome: string | null;

  @Column({ name: 'autor_id' })
  autorId: string;

  @Column({ name: 'autor_nome' })
  autorNome: string;

  @Column({ name: 'data_publicacao', type: 'timestamp' })
  dataPublicacao: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
