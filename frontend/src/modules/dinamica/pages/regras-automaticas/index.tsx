import { useState } from "react";
import { Settings, Zap, Plus, CheckCircle, XCircle } from "lucide-react";

interface RegraAutomatica {
  id: string;
  nome: string;
  gatilho: string;
  acao: string;
  valor: string;
  prioridade: "ALTA" | "MEDIA" | "BAIXA";
  execucoes: number;
  ativo: boolean;
}

const regrasMock: RegraAutomatica[] = [
  { id: "r1", nome: "Alta demanda → Aumentar tarifa",      gatilho: "Demanda > 200% da média horária",     acao: "Aplicar multiplicador",   valor: "2.0×",  prioridade: "ALTA",  execucoes: 142, ativo: true },
  { id: "r2", nome: "Pouca oferta → Bônus motoristas",     gatilho: "< 10 motoristas disponíveis na cidade",acao: "Enviar bônus push",        valor: "R$ 5",  prioridade: "ALTA",  execucoes: 78,  ativo: true },
  { id: "r3", nome: "Chuva detectada → Tarifa chuva",      gatilho: "Precipitação > 5mm/h (API clima)",    acao: "Aplicar multiplicador",   valor: "1.4×",  prioridade: "MEDIA", execucoes: 31,  ativo: true },
  { id: "r4", nome: "Excesso oferta → Desativar mult.",    gatilho: "Oferta > 200% da demanda",            acao: "Desativar multiplicadores",valor: "1.0×",  prioridade: "MEDIA", execucoes: 19,  ativo: false },
  { id: "r5", nome: "Horário morto → Desconto",            gatilho: "Demanda < 20% da média (00h–05h)",    acao: "Aplicar desconto",        valor: "-20%",  prioridade: "BAIXA", execucoes: 55,  ativo: false },
  { id: "r6", nome: "Meta diária atingida → Parar mult.", gatilho: "Corridas > meta diária configurada",  acao: "Desativar todos os mult.", valor: "1.0×",  prioridade: "BAIXA", execucoes: 8,   ativo: true },
];

const prioridadeCor = {
  ALTA:  "text-red-400 bg-red-900/20 border-red-800/40",
  MEDIA: "text-amber-400 bg-amber-900/20 border-amber-800/40",
  BAIXA: "text-blue-400 bg-blue-900/20 border-blue-800/40",
};

const RegrasAutomaticas: React.FC = () => {
  const [regras, setRegras] = useState(regrasMock);

  const toggle = (id: string) => setRegras(prev => prev.map(r => r.id === id ? { ...r, ativo: !r.ativo } : r));

  const ativas = regras.filter(r => r.ativo).length;
  const totalExec = regras.reduce((s, r) => s + r.execucoes, 0);

  return (
    <div className="flex flex-col gap-6 text-white">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold">Regras Automáticas</h2>
          <p className="text-neutral-400 text-sm mt-1">Automações de precificação dinâmica baseadas em condições.</p>
        </div>
        <button className="flex items-center gap-2 px-4 py-2 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-500 transition-all">
          <Plus size={14} /> Nova Regra
        </button>
      </div>

      <div className="grid grid-cols-3 gap-4">
        <div className="bg-neutral-900 border border-green-900/40 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1"><CheckCircle size={16} className="text-green-400" /><p className="text-xs text-neutral-400">Ativas</p></div>
          <p className="text-2xl font-bold text-green-400">{ativas}</p>
        </div>
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1"><XCircle size={16} className="text-neutral-500" /><p className="text-xs text-neutral-400">Inativas</p></div>
          <p className="text-2xl font-bold text-neutral-500">{regras.length - ativas}</p>
        </div>
        <div className="bg-neutral-900 border border-blue-900/40 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1"><Zap size={16} className="text-blue-400" /><p className="text-xs text-neutral-400">Execuções</p></div>
          <p className="text-2xl font-bold text-blue-400">{totalExec.toLocaleString("pt-BR")}</p>
        </div>
      </div>

      <div className="space-y-3">
        {regras.sort((a, b) => { const o = { ALTA: 0, MEDIA: 1, BAIXA: 2 }; return o[a.prioridade] - o[b.prioridade]; }).map(r => (
          <div key={r.id} className={`bg-neutral-900 border rounded-xl p-4 transition-all ${r.ativo ? "border-neutral-800" : "border-neutral-800/40 opacity-55"}`}>
            <div className="flex items-start justify-between">
              <div className="flex-1">
                <div className="flex items-center gap-3 mb-1">
                  <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold border ${prioridadeCor[r.prioridade]}`}>{r.prioridade}</span>
                  <h3 className="font-semibold text-sm">{r.nome}</h3>
                </div>
                <div className="grid grid-cols-3 gap-2 mt-2 text-xs">
                  <div className="bg-neutral-800 rounded p-2">
                    <p className="text-neutral-500 mb-0.5">Gatilho</p>
                    <p className="text-neutral-200">{r.gatilho}</p>
                  </div>
                  <div className="bg-neutral-800 rounded p-2">
                    <p className="text-neutral-500 mb-0.5">Ação</p>
                    <p className="text-neutral-200">{r.acao}</p>
                  </div>
                  <div className="bg-neutral-800 rounded p-2">
                    <p className="text-neutral-500 mb-0.5">Valor</p>
                    <p className="text-amber-400 font-bold">{r.valor}</p>
                  </div>
                </div>
                <p className="text-xs text-neutral-600 mt-2">
                  <Settings size={10} className="inline mr-1" />{r.execucoes} execuções registradas
                </p>
              </div>
              <button onClick={() => toggle(r.id)} className={`ml-4 px-3 py-1 text-xs rounded-lg border transition-all flex-shrink-0 ${r.ativo ? "bg-green-900/30 text-green-400 border-green-800/40 hover:bg-red-900/30 hover:text-red-400 hover:border-red-800/40" : "bg-neutral-800 text-neutral-400 border-neutral-700 hover:bg-green-900/30 hover:text-green-400 hover:border-green-800/40"}`}>
                {r.ativo ? "Ativo" : "Inativo"}
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export default RegrasAutomaticas;
