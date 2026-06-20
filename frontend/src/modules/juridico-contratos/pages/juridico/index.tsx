import { Scale, FileText, Shield, AlertTriangle, TrendingUp } from "lucide-react";

interface KpiJuridico {
  label: string;
  valor: string | number;
  sub?: string;
  cor: string;
  icon: React.ReactNode;
}

const kpis: KpiJuridico[] = [
  { label: "Processos Ativos",     valor: 3,       sub: "2 trabalhistas, 1 regulatório",  cor: "border-blue-900/40",   icon: <Scale size={16} className="text-blue-400" /> },
  { label: "Contratos Vigentes",   valor: 41,      sub: "31 franquias + 10 WL",           cor: "border-green-900/40",  icon: <FileText size={16} className="text-green-400" /> },
  { label: "Marcas Registradas",   valor: 1,       sub: "3 em análise no INPI",           cor: "border-purple-900/40", icon: <Shield size={16} className="text-purple-400" /> },
  { label: "Pendências LGPD",      valor: 2,       sub: "Revisão de privacidade",         cor: "border-amber-900/40",  icon: <AlertTriangle size={16} className="text-amber-400" /> },
];

const atividades = [
  { data: "2026-06-13", tipo: "Contrato",  desc: "Novo contrato de franquia assinado — Goiânia/GO",             status: "concluído" },
  { data: "2026-06-12", tipo: "Processo",  desc: "Audiência de conciliação — Proc. 0012345 — adiada",           status: "atenção" },
  { data: "2026-06-11", tipo: "INPI",      desc: "INPI publicou exigência para a marca TD PAY",                  status: "atenção" },
  { data: "2026-06-10", tipo: "Compliance",desc: "Relatório LGPD trimestral revisado e aprovado",               status: "concluído" },
  { data: "2026-06-08", tipo: "Contrato",  desc: "Renovação do contrato WL — Mototaxi Express confirmada",      status: "concluído" },
];

const statusCor = (s: string) => s === "concluído" ? "text-green-400" : "text-amber-400";

const Juridico: React.FC = () => (
  <div className="flex flex-col gap-6 text-white">
    <div>
      <h2 className="text-2xl font-bold">Painel Jurídico</h2>
      <p className="text-neutral-400 text-sm mt-1">Visão geral do departamento jurídico e principais indicadores.</p>
    </div>

    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
      {kpis.map(k => (
        <div key={k.label} className={`bg-neutral-900 border rounded-xl p-4 ${k.cor}`}>
          <div className="flex items-center gap-2 mb-1">{k.icon}<p className="text-xs text-neutral-400">{k.label}</p></div>
          <p className="text-2xl font-bold">{k.valor}</p>
          <p className="text-xs text-neutral-600 mt-1">{k.sub}</p>
        </div>
      ))}
    </div>

    <div className="grid grid-cols-2 gap-6">
      <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-5">
        <div className="flex items-center gap-2 mb-4"><TrendingUp size={14} className="text-neutral-400" /><h3 className="text-sm font-semibold text-neutral-300">Atividades Recentes</h3></div>
        <div className="space-y-3">
          {atividades.map((a, i) => (
            <div key={i} className="flex gap-3">
              <div className="flex-shrink-0 text-right w-16 text-[10px] text-neutral-600 pt-0.5">{new Date(a.data).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })}</div>
              <div className="flex-1 min-w-0 border-l border-neutral-800 pl-3">
                <div className="flex items-center gap-1.5 mb-0.5">
                  <span className="text-[10px] font-semibold text-neutral-500 uppercase">{a.tipo}</span>
                  <span className={`text-[10px] font-semibold ${statusCor(a.status)}`}>· {a.status}</span>
                </div>
                <p className="text-xs text-neutral-300">{a.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-5">
        <h3 className="text-sm font-semibold text-neutral-300 mb-4">Distribuição por Área</h3>
        {[
          { area: "Contratos",  qtd: 41, cor: "bg-green-600" },
          { area: "Processos",  qtd: 4,  cor: "bg-blue-600" },
          { area: "Marcas INPI",qtd: 4,  cor: "bg-purple-600" },
          { area: "Compliance", qtd: 6,  cor: "bg-amber-600" },
        ].map(r => (
          <div key={r.area} className="mb-3">
            <div className="flex justify-between text-xs mb-1"><span className="text-neutral-400">{r.area}</span><span className="text-neutral-400">{r.qtd}</span></div>
            <div className="h-2 bg-neutral-800 rounded-full overflow-hidden"><div className={`h-full ${r.cor} rounded-full`} style={{ width: `${Math.min((r.qtd / 41) * 100, 100)}%` }} /></div>
          </div>
        ))}
      </div>
    </div>
  </div>
);

export default Juridico;
