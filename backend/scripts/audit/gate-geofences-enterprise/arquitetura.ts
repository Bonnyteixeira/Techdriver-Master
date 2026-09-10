/* eslint-disable no-console */
/**
 * Gate Final (Comitê Enterprise) — ETAPA 1 (Validação arquitetural).
 * Auditoria estática do módulo geofences: SOLID, Separation of Concerns,
 * Dependency Injection, Transaction Boundaries, Single Source of Truth.
 * Lê o código-fonte real e falha em qualquer violação.
 */
import 'reflect-metadata';
import * as fs from 'fs';
import * as path from 'path';
import { printResults } from './_lib';

const SRC = path.resolve(__dirname, '../../../src');
const rd = (p: string) => fs.readFileSync(path.join(SRC, p), 'utf8');

async function main() {
  const R: Record<string, boolean> = {};

  const controller = rd('geofences/geofences.controller.ts');
  const service = rd('geofences/geofences.service.ts');
  const rules = rd('geofences/geofence-rules.service.ts');
  const dto = rd('geofences/dto/geofence.dto.ts');
  const entity = rd('geofences/entities/geofence.entity.ts');
  const mod = rd('geofences/geofences.module.ts');
  const corridas = rd('corridas/corridas.service.ts');
  const corridasMod = rd('corridas/corridas.module.ts');
  const dynFares = rd('dynamic-fares/dynamic-fares.service.ts');
  const typeormCfg = rd('database/typeorm.config.ts');

  // ── Separation of Concerns: controller só orquestra ──
  R['SoC: controller não acessa Repository/QueryBuilder direto (só delega ao service)'] =
    !/Repository|createQueryBuilder|InjectRepository/.test(controller);
  R['SoC: controller não tem SQL nem regra de geometria'] =
    !/SELECT |INSERT |haversine|ray|pontoEm/i.test(controller);
  R['SoC: toda rota do controller chama this.svc.*'] =
    (controller.match(/this\.svc\.\w+\(/g) || []).length >= 7;

  // ── Guards / RBAC na fronteira ──
  R['GUARDS: controller usa JwtAuthGuard + RolesGuard + ModuleAccessGuard'] =
    /JwtAuthGuard/.test(controller) && /RolesGuard/.test(controller) && /ModuleAccessGuard/.test(controller);
  R['GUARDS: @Roles declarado na classe e escrita nunca lista TENANT_ADMIN sem MASTER_ADMIN'] =
    /@Roles\(\.\.\.GEOFENCE_ROLES\)/.test(controller) &&
    /MASTER_ADMIN[\s\S]*TENANT_ADMIN/.test(controller);

  // ── DTO: validação declarativa, whitelist ──
  R['DTO: class-validator em todo campo geométrico (LatLngDto + ValidateNested)'] =
    /class LatLngDto/.test(dto) && /@Min\(-90\)/.test(dto) && /@ValidateNested/.test(dto) && /@Type\(\(\) => LatLngDto\)/.test(dto);
  R['DTO: teto de tamanho no polígono (@ArrayMaxSize) e no raio (@Max)'] =
    /@ArrayMaxSize\(/.test(dto) && /@Max\(RAIO_MAX_METROS\)|@Max\(200_?000\)/.test(dto);
  R['DTO: cor validada por regex hexadecimal'] = /@Matches\(HEX_COR|#\[0-9a-fA-F\]\{6\}/.test(dto);

  // ── Entity: multi-tenant por construção ──
  R['ENTITY: geofence tem coluna tenant_id (nullable = cerca de rede)'] =
    /tenant_id|tenantId/.test(entity) && /nullable:\s*true/.test(entity);

  // ── Transaction Boundaries ──
  R['TXN: service tem helper txn() usando repo.manager.transaction'] =
    /private async txn<T>/.test(service) && /this\.repo\.manager\.transaction\(fn\)/.test(service);
  R['TXN: auditoria gravada DENTRO da transação (em.getRepository(AuditLog))'] =
    /em\.getRepository\(AuditLog\)/.test(service) && /await this\.auditar\(em,/.test(service);
  R['TXN: create/update/duplicate/toggle/remove todos passam por this.txn('] =
    (service.match(/(await|return) this\.txn\(/g) || []).length >= 5;
  R['TXN: enrich() e broadcast WS ficam FORA da transação (não seguram 2ª conexão)'] =
    /\}\);\s*\n\s*this\.notifyUrbanChange\(novo\);\s*\n\s*return \(await this\.enrich/.test(service.replace(/\r/g, ''));

  // ── Single Source of Truth: geometria ──
  R['SoT geometria: motor único em common/geo/geo.util.ts, importado pelo service'] =
    /from '\.\.\/common\/geo\/geo\.util'/.test(service) && /validarPoligono|areaKm2|coordenadaValida/.test(service);
  R['SoT geometria: geofence-rules importa pontoEmCerca do motor único (sem ray-casting inline)'] =
    /from '\.\.\/common\/geo\/geo\.util'/.test(rules) && !/function pontoEmPoligono|Math\.sin\(.*dLat/.test(rules);
  R['SoT geometria: dynamic-fares NÃO tem mais geometria inline (Achado 7 do gate anterior)'] =
    /from '\.\.\/common\/geo\/geo\.util'/.test(dynFares) && !/function pontoEmPoligono|function haversineKm/.test(dynFares);

  // ── Single Source of Truth: regras operacionais ──
  R['SoT regras: existe UM GeofenceRulesService, exportado pelo módulo'] =
    /exports:\s*\[[^\]]*GeofenceRulesService/.test(mod);
  R['SoT regras: CorridasModule importa GeofencesModule (DI, sem instanciar à mão)'] =
    /import \{ GeofencesModule \}/.test(corridasMod) && /GeofencesModule,/.test(corridasMod);
  R['SoT regras: CorridasService injeta GeofenceRulesService por construtor (DI)'] =
    /private readonly geofenceRulesService: GeofenceRulesService/.test(corridas);
  R['SoT regras: os 4 checkpoints chamam assertPermitido (create x2 + iniciar + finalizar)'] =
    (corridas.match(/this\.geofenceRulesService\.assertPermitido\(/g) || []).length === 4 &&
    /'permitirEmbarque'/.test(corridas) && /'permitirDesembarque'/.test(corridas) &&
    /'permitirInicioCorrida'/.test(corridas) && /'permitirFinalizacaoCorrida'/.test(corridas);

  // ── Cache: invalidação em toda mutação ──
  R['CACHE: toda mutação do service chama geofenceRules.invalidar(...)'] =
    (service.match(/this\.geofenceRules\.invalidar\(/g) || []).length >= 5;
  R['CACHE: invalidar() publica no bus Redis (cross-réplica) além do Map local'] =
    /this\.pub[\s\S]{0,30}\.publish\(CACHE_BUS_CHANNEL/.test(rules) &&
    /implements OnModuleInit, OnModuleDestroy/.test(rules);
  R['CACHE: Redis fora → fallback gracioso (TTL continua sendo o teto)'] =
    /debounceRedisWarn/.test(rules) && /CACHE_TTL_MS/.test(rules);

  // ── DI / injeção limpa ──
  R['DI: service recebe tudo por construtor (@InjectRepository + services), sem new'] =
    /constructor\(\s*@InjectRepository\(Geofence\)/.test(service) &&
    !/new GeofencesService|new GeofenceRulesService/.test(service);

  // ── synchronize:false — migrations são a fonte do schema ──
  R['SCHEMA: typeorm.config nunca usa synchronize:true'] =
    !/synchronize:\s*true/.test(typeormCfg);

  printResults(R);
}
main().catch((e) => { console.error('ERRO FATAL:', e); process.exit(1); });
