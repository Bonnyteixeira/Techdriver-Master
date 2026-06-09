-- ─────────────────────────────────────────────────────────────────────────────
--  TechDriver — Bootstrap do Banco de Dados
--  Executado automaticamente na primeira inicialização do container PostgreSQL
-- ─────────────────────────────────────────────────────────────────────────────

-- Extensão para UUIDs (necessária para as PKs das entidades TypeORM)
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Extensão para busca textual em português (opcional mas recomendada)
CREATE EXTENSION IF NOT EXISTS "unaccent";

-- ─── Configurações de fuso horário ────────────────────────────────────────────
ALTER DATABASE techdriver_db SET timezone TO 'America/Sao_Paulo';

-- ─── Log de inicialização ─────────────────────────────────────────────────────
DO $$
BEGIN
  RAISE NOTICE '✅ TechDriver DB inicializado — extensões uuid-ossp e unaccent ativas';
END $$;
