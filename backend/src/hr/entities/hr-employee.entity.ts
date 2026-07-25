import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn } from 'typeorm';

export enum HrSexo { MASCULINO = 'MASCULINO', FEMININO = 'FEMININO', OUTRO = 'OUTRO' }
export enum HrEstadoCivil { SOLTEIRO = 'SOLTEIRO', CASADO = 'CASADO', DIVORCIADO = 'DIVORCIADO', VIUVO = 'VIUVO', UNIAO_ESTAVEL = 'UNIAO_ESTAVEL' }
export enum HrTipoVinculo { CLT = 'CLT', PJ = 'PJ', TERCEIRIZADO = 'TERCEIRIZADO', ESTAGIO = 'ESTAGIO', TEMPORARIO = 'TEMPORARIO' }
export enum HrStatusFuncionario { ATIVO = 'ATIVO', INATIVO = 'INATIVO', AFASTADO = 'AFASTADO' }
export enum HrStatusAcesso {
  CONVITE_ENVIADO = 'CONVITE_ENVIADO',
  AGUARDANDO_PRIMEIRO_ACESSO = 'AGUARDANDO_PRIMEIRO_ACESSO',
  ATIVO = 'ATIVO',
  BLOQUEADO = 'BLOQUEADO',
  INATIVO = 'INATIVO',
}

// tenant_id NULL = funcionário da própria Matriz. Quando possuiAcesso=true, userId
// aponta pra um User real (backend/src/users) com login funcional de verdade —
// diferente do protótipo antigo, que só simulava a criação de conta. `login` é
// mantido como campo de exibição/RH (o sistema real só autentica por e-mail); quem
// autentica de fato é `emailAcesso`, espelhado em User.email. Nunca guardamos senha
// em texto puro aqui — só o hash mora em User.passwordHash; a senha temporária só
// existe de passagem na resposta do POST/reset (ver HrService).
@Entity('hr_employees')
export class HrEmployee {
  @PrimaryGeneratedColumn('uuid') id: string;

  @Column({ name: 'tenant_id', type: 'uuid', nullable: true }) tenantId: string | null;
  @Column({ name: 'user_id', type: 'uuid', nullable: true }) userId: string | null;

  @Column({ type: 'text', nullable: true }) foto: string | null;

  @Column() nome: string;
  @Column() cpf: string;
  @Column({ nullable: true }) rg: string | null;
  @Column({ name: 'data_nascimento', type: 'date', nullable: true }) dataNascimento: Date | null;
  @Column({ type: 'enum', enum: HrSexo, nullable: true }) sexo: HrSexo | null;
  @Column({ name: 'estado_civil', type: 'enum', enum: HrEstadoCivil, nullable: true }) estadoCivil: HrEstadoCivil | null;

  @Column({ nullable: true }) telefone: string | null;
  @Column({ nullable: true }) celular: string | null;
  @Column({ nullable: true }) whatsapp: string | null;
  @Column() email: string;

  @Column({ nullable: true }) cep: string | null;
  @Column({ nullable: true }) rua: string | null;
  @Column({ nullable: true }) numero: string | null;
  @Column({ nullable: true }) complemento: string | null;
  @Column({ nullable: true }) bairro: string | null;
  @Column({ nullable: true }) cidade: string | null;
  @Column({ nullable: true }) estado: string | null;

  @Column() matricula: string;
  @Column({ name: 'data_admissao', type: 'date' }) dataAdmissao: Date;
  @Column({ name: 'departamento_id', type: 'uuid', nullable: true }) departamentoId: string | null;
  @Column({ name: 'funcao_id', type: 'uuid', nullable: true }) funcaoId: string | null;
  @Column({ nullable: true }) cargo: string | null;
  @Column({ name: 'gestor_responsavel_id', type: 'uuid', nullable: true }) gestorResponsavelId: string | null;
  @Column({ name: 'tipo_vinculo', type: 'enum', enum: HrTipoVinculo, default: HrTipoVinculo.CLT }) tipoVinculo: HrTipoVinculo;
  @Column({ type: 'enum', enum: HrStatusFuncionario, default: HrStatusFuncionario.ATIVO }) status: HrStatusFuncionario;

  @Column({ name: 'possui_acesso', default: false }) possuiAcesso: boolean;
  @Column({ name: 'email_acesso', nullable: true }) emailAcesso: string | null;
  @Column({ nullable: true }) login: string | null;
  @Column({ name: 'perfil_acesso', nullable: true }) perfilAcesso: string | null;
  @Column({ name: 'status_acesso', type: 'enum', enum: HrStatusAcesso, default: HrStatusAcesso.INATIVO }) statusAcesso: HrStatusAcesso;

  @Column({ type: 'jsonb', default: () => "'{}'" }) permissoes: Record<string, Record<string, boolean>>;

  @CreateDateColumn({ name: 'created_at' }) criadoEm: Date;
  @UpdateDateColumn({ name: 'updated_at' }) atualizadoEm: Date;
}
