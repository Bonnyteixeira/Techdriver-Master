import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomUUID } from 'crypto';
import { In, IsNull, Repository } from 'typeorm';
import { Setting } from './entities/setting.entity';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { IntegrationsService } from '../integrations/integrations.service';
import { Role } from '../roles/roles.enum';
import { executarComoRede } from '../common/rls/rls-context';

// RN-SEC: só MASTER_ADMIN/SUPER_ADMIN podem gravar configuração global da plataforma
// (tenant_id NULL) — os demais papéis "sem tenant" (FINANCIAL_ADMIN/SUPPORT_ADMIN/
// AUDITOR_ADMIN também têm tenantId=null) não devem poder sobrescrever chaves globais
// como GOOGLE_MAPS_API_KEY ou as credenciais de WhatsApp/Gateway/IA da Plataforma &
// Integrações só porque o endpoint deriva o escopo do tenantId do próprio chamador.
const PAPEIS_CONFIG_GLOBAL: readonly string[] = [Role.MASTER_ADMIN, Role.SUPER_ADMIN];

const KEY_IA = 'PLATFORM_AI_INTEGRATIONS';

// Achado real (auditoria RLS Fase C, 2026-09-30): GET/PUT /settings devolviam a
// franquia a mescla COMPLETA global + tenant — inclusive FCM_PRIVATE_KEY /
// FCM_CLIENT_EMAIL (conta de serviço Firebase da Matriz: enviar push como a
// plataforma) e marcadores internos de gateway. A mescla completa continua
// valendo para os consumidores INTERNOS (findAll); na RESPOSTA HTTP de papel
// que não é da Matriz só vão as chaves da própria franquia + as globais desta
// lista, que são de fato default de rede para o cliente.
const GLOBAL_HERDADA_NA_RESPOSTA = (key: string): boolean =>
  key === 'GOOGLE_MAPS_API_KEY' // mapas no painel/app (CLAUDE.md documenta a exceção)
  || key === KEY_IA // lista de IA da plataforma — sempre mascarada por sanitizeForRole
  || key.startsWith('CONTROLADORIA_'); // parâmetros não secretos (moeda, regime, alíquota)

export interface IntegracaoIA {
  id: string;
  nome: string;
  fornecedor: string;
  apiKey: string;
  modelo: string;
  status: 'ATIVO' | 'INATIVO' | 'ERRO';
  ultimoTeste: string | null;
  criadoEm: string;
}

@Injectable()
export class SettingsService {
  constructor(
    @InjectRepository(Setting)
    private readonly settingsRepository: Repository<Setting>,
    private readonly auditLogsService: AuditLogsService,
    private readonly integrationsService: IntegrationsService,
  ) {}

  // Sempre inclui as configurações globais (tenant_id IS NULL — definidas por
  // MASTER_ADMIN/SUPER_ADMIN em Plataforma & Integrações) como base, e sobrepõe com as
  // configurações específicas do tenant quando houver (uma franquia pode trocar a chave
  // global por uma própria via o wizard de cadastro). tenantId ausente/null retorna só o
  // conjunto global — é exatamente o caso de quem está logado como MASTER/SUPER admin.
  async findAll(tenantId?: string | null): Promise<Record<string, string>> {
    // RLS Fase C: a configuração global (tenant_id NULL, com segredos) é
    // privada no banco; a mescla de defaults de rede lê com elevação declarada.
    const globalRows = await executarComoRede('settings:defaults-da-rede',
      () => this.settingsRepository.find({ where: { tenantId: IsNull() } }));
    const merged: Record<string, string> = Object.fromEntries(globalRows.map((r) => [r.key, r.value]));

    if (tenantId) {
      const tenantRows = await this.settingsRepository.find({ where: { tenantId } });
      for (const row of tenantRows) merged[row.key] = row.value;
    }

    return merged;
  }

  // Auditoria de Segurança (Identity/Access/Governance, 2026-09) — achado real:
  // GET /settings devolve findAll() CRU pra qualquer papel autorizado a chamar
  // o controller, inclusive TENANT_ADMIN (papel de franquia, não Matriz). Isso
  // é intencional/necessário pra GOOGLE_MAPS_API_KEY (precisa cascatear como
  // default de rede pro cliente renderizar mapas — CLAUDE.md documenta essa
  // exceção explicitamente), mas KEY_IA (PLATFORM_AI_INTEGRATIONS) guarda
  // credenciais reais de provedor de IA (OpenAI/Anthropic/Gemini/OpenRouter)
  // cadastradas pela Matriz como default de PLATAFORMA — sem este filtro,
  // qualquer franqueado com um TENANT_ADMIN válido conseguia ler a apiKey em
  // texto puro (a criptografia em repouso do Setting.value não ajuda aqui: o
  // valor já vem decifrado pelo transformer antes de chegar no controller) só
  // com um GET /settings — sem nunca abrir a tela de Plataforma & Integrações,
  // que é onde o frontend restringe a visão a Matriz. Só MASTER_ADMIN/
  // SUPER_ADMIN (mesmo conjunto que já pode ESCREVER config global, ver
  // PAPEIS_CONFIG_GLOBAL) veem a apiKey em claro; qualquer outro papel recebe
  // os últimos 4 caracteres + máscara — o bastante pra reconhecer QUAL chave
  // está ativa sem poder reutilizá-la.
  /** O que a RESPOSTA HTTP pode conter para este papel (ver GLOBAL_HERDADA_NA_RESPOSTA). */
  async findAllParaResposta(tenantId: string | null | undefined, role?: string): Promise<Record<string, string>> {
    const merged = await this.findAll(tenantId);
    if (PAPEIS_CONFIG_GLOBAL.includes(role ?? '')) return merged;
    const proprias = tenantId ? await this.findOwn(tenantId) : {};
    const visiveis = Object.fromEntries(Object.entries(merged).filter(([k]) => k in proprias || GLOBAL_HERDADA_NA_RESPOSTA(k)));
    return this.sanitizeForRole(visiveis, role);
  }

  sanitizeForRole(data: Record<string, string>, role?: string): Record<string, string> {
    if (PAPEIS_CONFIG_GLOBAL.includes(role ?? '')) return data;
    const raw = data[KEY_IA];
    if (raw === undefined) return data;
    try {
      const lista = JSON.parse(raw) as IntegracaoIA[];
      const mascarada = lista.map((item) => ({
        ...item,
        apiKey: item.apiKey ? `${'•'.repeat(Math.max(item.apiKey.length - 4, 0))}${item.apiKey.slice(-4)}` : item.apiKey,
      }));
      return { ...data, [KEY_IA]: JSON.stringify(mascarada) };
    } catch {
      // Valor inesperado (não é a lista de IntegracaoIA que este código escreve)
      // — não tenta mascarar algo que não reconhece, devolve como veio.
      return data;
    }
  }

  // Lê só o escopo exato (sem herdar o global como base) — para credenciais que
  // precisam ser um conjunto coerente e nunca uma mistura tenant+global, como o FCM de
  // cada franquia em FcmService. findAll() mistura por design (ex.: GOOGLE_MAPS_API_KEY);
  // este método é o par de leitura do escopo gravado por upsertMany(tenantId, ...).
  async findOwn(tenantId: string | null): Promise<Record<string, string>> {
    const rows = await this.settingsRepository.find({ where: { tenantId: tenantId === null ? IsNull() : tenantId } });
    return Object.fromEntries(rows.map((r) => [r.key, r.value]));
  }

  async upsertMany(tenantId: string | null | undefined, updates: Record<string, string>, userId?: string, role?: string): Promise<Record<string, string>> {
    const scope = tenantId ?? null;
    if (scope === null && !PAPEIS_CONFIG_GLOBAL.includes(role ?? '')) {
      throw new ForbiddenException('Apenas MASTER_ADMIN ou SUPER_ADMIN podem alterar configurações globais da plataforma.');
    }
    // Gate 7 (N+1 real, achado da auditoria): antes fazia 1 findOne por chave
    // dentro do loop — salvar um formulário de 20+ configurações de uma vez
    // (ex.: Plataforma & Integrações) disparava 20+ SELECTs em série só pra
    // checar existência. Agora é 1 SELECT batelado (In(keys)) fora do loop;
    // os writes continuam 1 por chave (são N updates/inserts reais, não N+1).
    const keys = Object.keys(updates);
    const existingRows = keys.length
      ? await this.settingsRepository.find({
          where: { tenantId: scope === null ? IsNull() : scope, key: In(keys) },
        })
      : [];
    const existingByKey = new Map(existingRows.map((r) => [r.key, r]));
    for (const [key, value] of Object.entries(updates)) {
      const existing = existingByKey.get(key);
      if (existing) {
        await this.settingsRepository.update(existing.id, { value });
      } else {
        try {
          await this.settingsRepository.save(this.settingsRepository.create({ tenantId: scope, key, value }));
        } catch (err) {
          // Achado real de concorrência (Auditoria Enterprise Platinum):
          // reproduzido ao vivo com N requisições simultâneas pra uma MESMA
          // chave nova — o SELECT em lote acima é check-then-act, então todas
          // chegam aqui achando que a chave não existe ainda. Sem este catch,
          // quem perde a corrida do INSERT recebia um 500 genérico
          // ("duplicate key value violates unique constraint") em vez de ter
          // a própria escrita aplicada — mesmo padrão de
          // CentralAtendimentoService.resolverConfiguracao: quem perdeu a
          // corrida reaproveita a linha do vencedor e aplica seu valor por
          // cima (UPDATE), nunca propaga o 500. Só o buraco de índice único
          // (ver migration AddSettingsGlobalKeyUniqueIndex) faz esse catch
          // disparar de verdade pra config global (tenant_id NULL).
          if ((err as { code?: string })?.code !== '23505') throw err;
          const vencedora = await this.settingsRepository.findOne({
            where: { tenantId: scope === null ? IsNull() : scope, key },
          });
          if (!vencedora) throw err;
          await this.settingsRepository.update(vencedora.id, { value });
        }
      }
      await this.auditLogsService.log({ tenantId: scope ?? undefined, userId, action: 'SETTINGS_ATUALIZACAO', resource: 'settings', resourceId: key });
    }
    return this.findAll(tenantId);
  }

  // Achado real de concorrência (Auditoria Enterprise Platinum — Inteligência
  // Artificial): as listas (Gateways/IA) guardadas como um array JSON num
  // único `settings.value` eram lidas/mutadas/gravadas pelo FRONTEND (GET
  // settings → parse → push/filter → PUT settings inteiro de volta) — um
  // clássico read-modify-write em 2 requisições HTTP separadas. Dois admins
  // cadastrando uma integração de IA cada, quase ao mesmo tempo, faziam o
  // segundo PUT sobrescrever a lista inteira a partir de um snapshot
  // desatualizado, APAGANDO silenciosamente o item que o primeiro acabara de
  // criar — sem nenhum erro. Gateways/Roteamento Financeiro já saíram desse
  // padrão (viraram tabela própria, TenantPaymentProvidersService) pelo
  // mesmo motivo; IA continuava exposta porque list() nunca teve concorrência
  // de escrita alta o bastante pra aparecer em teste manual. mutateJsonList
  // fecha o buraco SEM precisar de uma tabela nova: toda a leitura+mutação+
  // escrita agora acontece numa única transação no backend, serializada por
  // advisory lock (mesma técnica de LanguagesService.applyDefaultChangeAtomic)
  // — o app nunca mais manda a lista inteira de volta, só o item que mudou.
  private async mutateJsonList<T>(
    scope: string | null,
    key: string,
    mutate: (atual: T[]) => T[],
    userId: string | undefined,
    role: string | undefined,
    action: string,
  ): Promise<T[]> {
    if (scope === null && !PAPEIS_CONFIG_GLOBAL.includes(role ?? '')) {
      throw new ForbiddenException('Apenas MASTER_ADMIN ou SUPER_ADMIN podem alterar configurações globais da plataforma.');
    }
    return this.settingsRepository.manager.transaction(async (mgr) => {
      const repo = mgr.getRepository(Setting);
      // Trava por (escopo, chave) ANTES de ler — cobre também o caso da lista
      // ainda não existir como linha nenhuma (SELECT ... FOR UPDATE não trava
      // nada quando não há linha pra travar; advisory lock não tem esse buraco).
      await mgr.query('SELECT pg_advisory_xact_lock(hashtext($1)::bigint)', [`${scope ?? 'GLOBAL'}:${key}`]);
      const row = await repo.findOne({ where: { tenantId: scope === null ? IsNull() : scope, key } });
      const atual: T[] = row ? JSON.parse(row.value) : [];
      const novo = mutate(atual);
      const serial = JSON.stringify(novo);
      if (row) await repo.update(row.id, { value: serial });
      else await repo.save(repo.create({ tenantId: scope, key, value: serial }));
      await this.auditLogsService.log({ tenantId: scope ?? undefined, userId, action, resource: 'settings', resourceId: key });
      return novo;
    });
  }

  async listIaIntegrations(tenantId?: string | null): Promise<IntegracaoIA[]> {
    const all = await this.findAll(tenantId);
    const raw = all[KEY_IA];
    return raw ? (JSON.parse(raw) as IntegracaoIA[]) : [];
  }

  async createIaIntegration(
    scope: string | null,
    payload: { nome: string; fornecedor: string; apiKey: string; modelo: string },
    userId?: string,
    role?: string,
  ): Promise<IntegracaoIA> {
    const novo: IntegracaoIA = {
      id: randomUUID(),
      nome: payload.nome,
      fornecedor: payload.fornecedor,
      apiKey: payload.apiKey,
      modelo: payload.modelo,
      status: 'INATIVO',
      ultimoTeste: null,
      criadoEm: new Date().toISOString(),
    };
    await this.mutateJsonList<IntegracaoIA>(scope, KEY_IA, (atual) => [...atual, novo], userId, role, 'IA_INTEGRACAO_CRIACAO');
    return novo;
  }

  async testarIaIntegration(scope: string | null, id: string, userId?: string, role?: string): Promise<IntegracaoIA> {
    // O teste de conectividade real (chamada HTTP ao provedor) não pode rodar
    // dentro da transação que segura o advisory lock (travaria a lista
    // inteira pelo tempo da chamada de rede) — lê fora, testa fora, e só a
    // GRAVAÇÃO do resultado passa pela mutação atômica.
    const alvo = (await this.listIaIntegrations(scope)).find((i) => i.id === id);
    if (!alvo) throw new NotFoundException('Integração de IA não encontrada');
    const teste = await this.integrationsService.testAI(alvo.fornecedor, alvo.apiKey);
    const resultado: IntegracaoIA = { ...alvo, status: teste.valid ? 'ATIVO' : 'ERRO', ultimoTeste: new Date().toISOString() };
    await this.mutateJsonList<IntegracaoIA>(
      scope,
      KEY_IA,
      (atual) => atual.map((i) => (i.id === id ? resultado : i)),
      userId,
      role,
      'IA_INTEGRACAO_TESTE',
    );
    return resultado;
  }

  async removeIaIntegration(scope: string | null, id: string, userId?: string, role?: string): Promise<void> {
    await this.mutateJsonList<IntegracaoIA>(scope, KEY_IA, (atual) => atual.filter((i) => i.id !== id), userId, role, 'IA_INTEGRACAO_EXCLUSAO');
  }
}
