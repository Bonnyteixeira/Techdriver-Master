-- ═══════════════════════════════════════════════════════════════════════════
-- DEMO (só ambiente local) — preenche o Dashboard de Serviços Personalizados
-- com vendas fictícias dos últimos 90 dias, para visualizar a tela.
--
-- Como funciona: grava registros em settlement_outbox (a mesma fonte do
-- dashboard) marcados com "_demo_dashboard": true e status PROCESSADO — o
-- worker de fechamento só pega PENDENTE/EM_PROCESSAMENTO, então NENHUM
-- crédito de carteira, repasse ou pagamento é gerado. As corridas são ids
-- fictícios (não existem em `corridas`).
--
-- A divisão 80/20 é só ilustrativa (as corridas fictícias não têm motorista);
-- no real, a divisão segue a modalidade de cobrança de cada motorista.
--
-- Uso:   docker exec -i techdriver_postgres sh -c 'psql -U $POSTGRES_USER -d $POSTGRES_DB' < servicos-dashboard-demo.sql
-- Limpar: servicos-dashboard-demo-limpar.sql
-- NUNCA rodar em produção.
-- ═══════════════════════════════════════════════════════════════════════════
BEGIN;

-- Idempotente: refaz a demo do zero.
DELETE FROM settlement_outbox WHERE payload ? '_demo_dashboard';

INSERT INTO settlement_outbox (tenant_id, corrida_id, payload, status, processado_em, created_at)
SELECT s.tenant_id,
       gen_random_uuid(),
       jsonb_build_object(
         '_demo_dashboard', true,
         'splitsServicosPersonalizados', jsonb_build_array(jsonb_build_object(
           'servicoId', s.id, 'nome', s.nome, 'valor', pv.v,
           'motoristaPct', 80, 'franquiaPct', 20,
           'valorMotorista', round(pv.v * 0.8, 2), 'valorFranquia', pv.v - round(pv.v * 0.8, 2)))),
       'PROCESSADO',
       now(),
       now() - make_interval(days => d) - make_interval(hours => floor(random() * 20)::int)
  FROM custom_services s
  -- Serviço com preço 0 (cadastro de teste) entra com R$ 3,00 só na demo.
  CROSS JOIN LATERAL (SELECT CASE WHEN COALESCE((s.config->'precificacao'->>'valor')::numeric, 0) > 0
                                  THEN (s.config->'precificacao'->>'valor')::numeric ELSE 3 END AS v) pv
  -- Cada serviço tem um "peso" fixo (vende mais ou menos) e as vendas crescem
  -- ao longo do período, para a evolução ter forma.
  CROSS JOIN LATERAL (SELECT 1 + abs(hashtext(s.id::text)) % 5 AS peso) w
  CROSS JOIN generate_series(0, 89) AS d
  CROSS JOIN LATERAL generate_series(1, floor(random() * w.peso * (1.7 - d / 90.0))::int) AS k
 WHERE s.status = 'ATIVO';

SELECT s.nome, t.name AS franquia, COUNT(*) AS vendas_demo
  FROM settlement_outbox so
  CROSS JOIN LATERAL jsonb_array_elements(so.payload->'splitsServicosPersonalizados') e
  JOIN custom_services s ON s.id::text = e->>'servicoId'
  JOIN tenants t ON t.id = s.tenant_id
 WHERE so.payload ? '_demo_dashboard'
 GROUP BY 1, 2 ORDER BY 3 DESC;

COMMIT;
