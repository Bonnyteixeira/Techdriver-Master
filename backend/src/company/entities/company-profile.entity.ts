import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn } from 'typeorm';

export interface CompanyListItem {
  titulo: string;
  /** Nome curto do ícone resolvido no app (ver AboutScreen → ICONS). */
  icone?: string | null;
  descricao?: string | null;
}

// Conteúdo institucional exibido na tela "Sobre o TechDriver" do app do
// motorista (BR-ABOUT-002: nada fixo no aplicativo).
//
// Escopo igual ao de `settings`: `tenant_id` NULL é o padrão da Matriz, válido
// para toda a rede; uma franquia com linha própria sobrepõe. Foi reaproveitado
// esse mesmo desenho em vez de obrigar cada franquia a preencher tudo de novo
// — a maioria usa o texto institucional da rede, e só quem quer personalizar
// cria a própria linha (ver CompanyService.resolveProfile).
//
// Contatos institucionais moram aqui e não numa `company_contacts` separada
// de propósito: a relação seria estritamente 1:1 com esta tabela (um bloco de
// contato por operação), então uma segunda tabela só acrescentaria um JOIN e
// um estado inválido possível (perfil sem contato) sem nenhum ganho.
@Entity('company_profile')
export class CompanyProfile {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  // Unicidade é garantida por dois índices ÚNICOS PARCIAIS criados na
  // migração (um por franquia + um único global). Não dá pra declarar aqui
  // com @Index({unique:true}): isso geraria um índice comum, que no Postgres
  // não impede várias linhas com tenant_id NULL — NULLs não conflitam entre si.
  @Column({ name: 'tenant_id', type: 'uuid', nullable: true })
  tenantId: string | null;

  // ─── Bloco institucional ────────────────────────────────────────────────
  @Column({ type: 'text', nullable: true })
  descricao: string | null;

  @Column({ type: 'text', nullable: true })
  missao: string | null;

  // ─── Blocos de lista (título + ícone) ───────────────────────────────────
  @Column({ name: 'tecnologia_itens', type: 'jsonb', nullable: true })
  tecnologiaItens: CompanyListItem[] | null;

  @Column({ name: 'seguranca_itens', type: 'jsonb', nullable: true })
  segurancaItens: CompanyListItem[] | null;

  @Column({ type: 'jsonb', nullable: true })
  certificacoes: CompanyListItem[] | null;

  // ─── Licenciamento / copyright ──────────────────────────────────────────
  @Column({ name: 'licenciamento_texto', type: 'text', nullable: true })
  licenciamentoTexto: string | null;

  @Column({ name: 'copyright_texto', type: 'text', nullable: true })
  copyrightTexto: string | null;

  // ─── Contato institucional ──────────────────────────────────────────────
  @Column({ name: 'contato_telefone', nullable: true })
  contatoTelefone: string | null;

  @Column({ name: 'contato_whatsapp', nullable: true })
  contatoWhatsapp: string | null;

  @Column({ name: 'contato_email', nullable: true })
  contatoEmail: string | null;

  @Column({ name: 'contato_website', nullable: true })
  contatoWebsite: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
