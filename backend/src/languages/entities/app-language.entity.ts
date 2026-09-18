import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn } from 'typeorm';

// Catálogo de idiomas suportados pela plataforma — diferente de
// i18n/entities/tenant-locale.entity.ts (que é idioma/moeda/fuso POR
// FRANQUIA, usado pra formatar dinheiro/data). Este aqui é a lista de
// idiomas de INTERFACE que cada usuário pode escolher individualmente (app
// mobile, Central de Idiomas) — plataforma inteira, não por tenant, porque
// é uma decisão de produto/engenharia (quais idiomas o app suporta), não
// operacional de franquia.
@Entity('app_languages')
export class AppLanguage {
  @PrimaryGeneratedColumn('uuid') id: string;

  @Column({ unique: true }) codigo: string; // ex.: "pt-BR"
  @Column() nome: string; // ex.: "Português (Brasil)"
  @Column() bandeira: string; // emoji, ex.: "🇧🇷"
  @Column({ default: true }) ativo: boolean;
  @Column({ default: 0 }) ordem: number;
  // Fallback da plataforma quando o idioma do aparelho não é suportado
  // (BR-LANG-009) — só um pode ser true por vez. Achado real de concorrência
  // (Auditoria Enterprise Platinum): reproduzido ao vivo com 2 trocas de
  // idioma padrão simultâneas — o service fazia "zera todos" + "seta este"
  // em 2 statements separados, sem nada impedindo as duas corridas de
  // intercalar e terminar com 2 linhas padrao=true. A garantia de verdade
  // agora é o índice único parcial (migration AddAppLanguagesSingleDefaultIndex);
  // o service (update()) roda os 2 statements numa transação com retry em
  // 23505, ver LanguagesService.applyDefaultChangeAtomic.
  @Column({ default: false }) padrao: boolean;

  @CreateDateColumn({ name: 'created_at' }) createdAt: Date;
  @UpdateDateColumn({ name: 'updated_at' }) updatedAt: Date;
}
