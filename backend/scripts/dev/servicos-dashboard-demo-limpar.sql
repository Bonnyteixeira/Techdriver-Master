-- Remove TODAS as vendas fictícias criadas por servicos-dashboard-demo.sql.
-- Uso: docker exec -i techdriver_postgres sh -c 'psql -U $POSTGRES_USER -d $POSTGRES_DB' < servicos-dashboard-demo-limpar.sql
DELETE FROM settlement_outbox WHERE payload ? '_demo_dashboard';
