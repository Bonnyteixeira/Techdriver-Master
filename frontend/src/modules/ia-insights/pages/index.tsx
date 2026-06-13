import React, { useState, useEffect } from 'react';
import { Brain, TrendingUp, Car, Users, Star, AlertCircle, RefreshCw, Lightbulb, CheckCircle } from 'lucide-react';
import api from '../../../services/api';
import { useAuth } from '../../../contexts/AuthContext';

const fmt = (v: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v);
const fmtNum = (v: number) => new Intl.NumberFormat('pt-BR').format(v);

interface Insights {
  corridas: { total: number; receitaTotal: number; ticketMedio: number; taxaCancelamento: number };
  motoristas: { total: number; ativos: number; avaliacaoMedia: number };
  ia: { analisesFraude: number; analisesPrecificacao: number };
  insights: string[];
  generatedAt: string;
}

const KpiCard: React.FC<{ title: string; value: string; subtitle?: string; icon: React.ReactNode; color?: string }> = ({ title, value, subtitle, icon, color = 'text-blue-400' }) => (
  <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-5 flex items-start gap-4">
    <div className={`mt-0.5 ${color}`}>{icon}</div>
    <div>
      <p className="text-neutral-400 text-sm">{title}</p>
      <p className="text-white text-2xl font-bold mt-0.5">{value}</p>
      {subtitle && <p className="text-neutral-500 text-xs mt-1">{subtitle}</p>}
    </div>
  </div>
);

export default function IaInsights() {
  const { user } = useAuth();
  const [insights, setInsights] = useState<Insights | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const { data } = await api.get('/ai/insights');
      setInsights(data.data);
    } catch {
      setError('Erro ao carregar insights. Verifique se há dados suficientes.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void load(); }, [user?.tenantId]);

  return (
    <div className="p-8 text-white space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold flex items-center gap-3">
            <Brain className="text-blue-400" size={32} /> IA Insights
          </h1>
          <p className="text-neutral-400 text-sm mt-1">Análises inteligentes e recomendações automáticas</p>
        </div>
        <button onClick={() => void load()} disabled={loading}
          className="flex items-center gap-2 px-4 py-2 bg-neutral-800 hover:bg-neutral-700 rounded-lg text-sm transition-all disabled:opacity-50">
          <RefreshCw size={15} className={loading ? 'animate-spin' : ''} /> Atualizar
        </button>
      </div>

      {loading && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[...Array(6)].map((_, i) => (
            <div key={i} className="bg-neutral-900 border border-neutral-800 rounded-xl p-5 h-24 animate-pulse" />
          ))}
        </div>
      )}

      {error && !loading && (
        <div className="bg-red-900/20 border border-red-800 rounded-xl p-4 flex items-center gap-3 text-red-300">
          <AlertCircle size={18} /> {error}
        </div>
      )}

      {insights && !loading && (
        <>
          {/* KPIs */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <KpiCard title="Corridas Totais" value={fmtNum(insights.corridas.total)} icon={<Car size={22} />} color="text-blue-400" />
            <KpiCard title="Receita Total" value={fmt(insights.corridas.receitaTotal)} icon={<TrendingUp size={22} />} color="text-green-400" />
            <KpiCard title="Ticket Médio" value={fmt(insights.corridas.ticketMedio)} icon={<TrendingUp size={22} />} color="text-cyan-400" />
            <KpiCard
              title="Taxa de Cancelamento"
              value={`${insights.corridas.taxaCancelamento}%`}
              subtitle={insights.corridas.taxaCancelamento > 15 ? 'Acima do recomendado (15%)' : 'Dentro do esperado'}
              icon={<AlertCircle size={22} />}
              color={insights.corridas.taxaCancelamento > 15 ? 'text-red-400' : 'text-neutral-400'}
            />
            <KpiCard
              title="Motoristas"
              value={`${insights.motoristas.ativos}/${insights.motoristas.total}`}
              subtitle="ativos / total cadastrados"
              icon={<Users size={22} />}
              color="text-purple-400"
            />
            <KpiCard
              title="Avaliação Média"
              value={`${insights.motoristas.avaliacaoMedia} ★`}
              subtitle={insights.motoristas.avaliacaoMedia < 4.0 ? 'Abaixo do ideal (4.0)' : 'Satisfatório'}
              icon={<Star size={22} />}
              color={insights.motoristas.avaliacaoMedia < 4.0 ? 'text-yellow-400' : 'text-amber-400'}
            />
          </div>

          {/* IA Analyses */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-5">
              <h3 className="font-semibold mb-3 flex items-center gap-2"><Brain size={16} className="text-blue-400" /> Análises de IA Realizadas</h3>
              <div className="space-y-3">
                <div className="flex justify-between items-center">
                  <span className="text-sm text-neutral-400">Análises de fraude/risco</span>
                  <span className="font-semibold">{fmtNum(insights.ia.analisesFraude)}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-sm text-neutral-400">Precificações dinâmicas</span>
                  <span className="font-semibold">{fmtNum(insights.ia.analisesPrecificacao)}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-sm text-neutral-400">Total de análises</span>
                  <span className="font-bold text-blue-400">{fmtNum(insights.ia.analisesFraude + insights.ia.analisesPrecificacao)}</span>
                </div>
              </div>
            </div>

            {/* Recommendations */}
            <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-5">
              <h3 className="font-semibold mb-3 flex items-center gap-2"><Lightbulb size={16} className="text-yellow-400" /> Recomendações Automáticas</h3>
              {insights.insights.length === 0 ? (
                <div className="flex items-center gap-2 text-green-400 text-sm">
                  <CheckCircle size={16} className="text-green-400" /> Tudo certo! Nenhuma recomendação crítica no momento.
                </div>
              ) : (
                <ul className="space-y-2">
                  {insights.insights.map((rec, i) => (
                    <li key={i} className="flex items-start gap-2 text-sm text-neutral-300">
                      <AlertCircle size={14} className="text-yellow-400 flex-shrink-0 mt-0.5" />
                      {rec}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          <p className="text-xs text-neutral-600">Atualizado em: {new Date(insights.generatedAt).toLocaleString('pt-BR')}</p>
        </>
      )}
    </div>
  );
}
