import React from 'react';
import { TrendingUp, Car, Users, Star, DollarSign, BarChart2 } from 'lucide-react';
import { useFranchiseeDashboard } from '../../../hooks/useFranchisee';

interface KpiCardProps {
  title: string;
  value: string | number;
  subtitle?: string;
  icon: React.ReactNode;
  color?: string;
}

const KpiCard: React.FC<KpiCardProps> = ({ title, value, subtitle, icon, color = 'text-blue-400' }) => (
  <div className="bg-neutral-900 border border-neutral-700 rounded-xl p-5 flex items-start gap-4">
    <div className={`mt-0.5 ${color}`}>{icon}</div>
    <div>
      <p className="text-neutral-400 text-sm">{title}</p>
      <p className="text-white text-2xl font-bold mt-0.5">{value}</p>
      {subtitle && <p className="text-neutral-500 text-xs mt-1">{subtitle}</p>}
    </div>
  </div>
);

const fmt = (v: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v);

interface DashboardProps {
  tenantId: string;
}

const Dashboard: React.FC<DashboardProps> = ({ tenantId }) => {
  const { stats, loading, error } = useFranchiseeDashboard(tenantId);

  if (loading) return <div className="p-8 text-neutral-400">Carregando dashboard...</div>;
  if (error) return <div className="p-8 text-red-400">{error}</div>;
  if (!stats) return null;

  return (
    <div className="p-8 text-white">
      <h1 className="text-3xl font-bold mb-2">Painel da Franquia</h1>
      <p className="text-neutral-400 mb-8 text-sm">Visão geral do desempenho operacional e financeiro</p>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 mb-8">
        <KpiCard title="Corridas Totais" value={stats.totalCorridas.toLocaleString('pt-BR')} subtitle={`${stats.corridasHoje} hoje`} icon={<Car size={22} />} color="text-blue-400" />
        <KpiCard title="Faturamento Total" value={fmt(stats.faturamento)} subtitle={`${fmt(stats.faturamentoHoje)} hoje`} icon={<DollarSign size={22} />} color="text-green-400" />
        <KpiCard title="Royalty Estimado" value={fmt(stats.royaltyEstimado)} subtitle="sobre o faturamento total" icon={<TrendingUp size={22} />} color="text-yellow-400" />
        <KpiCard title="Motoristas Ativos" value={stats.motoristasAtivos} icon={<Users size={22} />} color="text-purple-400" />
        <KpiCard title="Avaliação Média" value={`${stats.avaliacaoMedia} ★`} icon={<Star size={22} />} color="text-amber-400" />
        <KpiCard title="Ticket Médio" value={stats.totalCorridas > 0 ? fmt(stats.faturamento / stats.totalCorridas) : 'R$ 0'} icon={<BarChart2 size={22} />} color="text-cyan-400" />
      </div>
    </div>
  );
};

export default Dashboard;
