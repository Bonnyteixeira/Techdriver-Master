import { CheckCircle, AlertCircle, Clock, Shield } from "lucide-react";

type StatusCompliance = "CONFORME" | "PENDENTE" | "NAO_CONFORME" | "EM_REVISAO";

interface ItemCompliance {
  id: string;
  area: string;
  item: string;
  responsavel: string;
  prazo?: string;
  status: StatusCompliance;
  observacao?: string;
}

const itens: ItemCompliance[] = [
  { id: "c1",  area: "LGPD",        item: "Política de Privacidade atualizada",           responsavel: "Jurídico",    status: "CONFORME" },
  { id: "c2",  area: "LGPD",        item: "DPA com fornecedores assinados",                responsavel: "Jurídico",    status: "CONFORME" },
  { id: "c3",  area: "LGPD",        item: "Encarregado de Dados (DPO) nomeado",            responsavel: "RH",          status: "PENDENTE",     prazo: "2026-07-01", observacao: "Processo seletivo em andamento" },
  { id: "c4",  area: "Trabalhista", item: "Contratos de motoristas (parceria/PJ)",          responsavel: "Jurídico",    status: "CONFORME" },
  { id: "c5",  area: "Trabalhista", item: "Seguro de vida coletivo colaboradores",          responsavel: "RH",          status: "CONFORME" },
  { id: "c6",  area: "Fiscal",      item: "Certidão Negativa Federal",                     responsavel: "Contabilidade",status: "CONFORME" },
  { id: "c7",  area: "Fiscal",      item: "Certidão Negativa Estadual (MG)",               responsavel: "Contabilidade",status: "EM_REVISAO",   prazo: "2026-06-30" },
  { id: "c8",  area: "Regulatório", item: "Licença de operação municipal",                 responsavel: "Jurídico",    status: "NAO_CONFORME", prazo: "2026-06-15", observacao: "Documentação pendente na SMTT" },
  { id: "c9",  area: "Segurança",   item: "ISO 27001 — SGSI certificação",                 responsavel: "TI",          status: "EM_REVISAO",   prazo: "2026-09-01" },
  { id: "c10", area: "Anticorrupção", item: "Código de Ética publicado e treinamento realizado",  responsavel: "Compliance",  status: "CONFORME" },
];

const statusCfg: Record<StatusCompliance, { cls: string; Icon: React.ElementType; label: string }> = {
  CONFORME:      { cls: "text-green-400 bg-green-900/20 border-green-800/40",   Icon: CheckCircle, label: "Conforme" },
  PENDENTE:      { cls: "text-amber-400 bg-amber-900/20 border-amber-800/40",   Icon: Clock,       label: "Pendente" },
  NAO_CONFORME:  { cls: "text-red-400 bg-red-900/20 border-red-800/40",         Icon: AlertCircle, label: "Não conforme" },
  EM_REVISAO:    { cls: "text-blue-400 bg-blue-900/20 border-blue-800/40",      Icon: Clock,       label: "Em revisão" },
};

const areaCor: Record<string, string> = {
  LGPD:         "text-purple-400",
  Trabalhista:  "text-blue-400",
  Fiscal:       "text-amber-400",
  Regulatório:  "text-orange-400",
  Segurança:    "text-red-400",
  Anticorrupção:"text-green-400",
};

const Compliance: React.FC = () => {
  const conforme    = itens.filter(i => i.status === "CONFORME").length;
  const naoConforme = itens.filter(i => i.status === "NAO_CONFORME").length;
  const pendentes   = itens.filter(i => i.status === "PENDENTE" || i.status === "EM_REVISAO").length;
  const score       = Math.round((conforme / itens.length) * 100);

  const areas = [...new Set(itens.map(i => i.area))];

  return (
    <div className="flex flex-col gap-6 text-white">
      <div>
        <h2 className="text-2xl font-bold">Compliance Corporativo</h2>
        <p className="text-neutral-400 text-sm mt-1">Políticas internas, auditorias e conformidade regulatória.</p>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-neutral-900 border border-green-900/40 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1"><Shield size={16} className="text-green-400" /><p className="text-xs text-neutral-400">Score Compliance</p></div>
          <p className="text-2xl font-bold text-green-400">{score}%</p>
        </div>
        <div className="bg-neutral-900 border border-green-900/40 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1"><CheckCircle size={16} className="text-green-400" /><p className="text-xs text-neutral-400">Conformes</p></div>
          <p className="text-2xl font-bold text-green-400">{conforme}</p>
        </div>
        <div className="bg-neutral-900 border border-amber-900/40 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1"><Clock size={16} className="text-amber-400" /><p className="text-xs text-neutral-400">Pendentes</p></div>
          <p className="text-2xl font-bold text-amber-400">{pendentes}</p>
        </div>
        <div className="bg-neutral-900 border border-red-900/40 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-1"><AlertCircle size={16} className="text-red-400" /><p className="text-xs text-neutral-400">Não Conformes</p></div>
          <p className="text-2xl font-bold text-red-400">{naoConforme}</p>
        </div>
      </div>

      {naoConforme > 0 && (
        <div className="bg-red-900/10 border border-red-800/30 rounded-xl p-4 text-xs text-red-300/80">
          <strong>Atenção:</strong> {naoConforme} item(ns) fora de conformidade requerem ação imediata.
        </div>
      )}

      {areas.map(area => {
        const itensArea = itens.filter(i => i.area === area);
        return (
          <div key={area} className="bg-neutral-900 border border-neutral-800 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-neutral-800 bg-neutral-800/40">
              <h3 className={`text-sm font-semibold ${areaCor[area] ?? "text-neutral-300"}`}>{area}</h3>
            </div>
            <div className="divide-y divide-neutral-800/40">
              {itensArea.map(it => {
                const cfg = statusCfg[it.status];
                const Icon = cfg.Icon;
                return (
                  <div key={it.id} className="px-4 py-3 flex items-start justify-between gap-4 hover:bg-neutral-800/20 transition-colors">
                    <div className="flex-1">
                      <p className="text-sm text-neutral-200">{it.item}</p>
                      <div className="flex gap-3 mt-1 text-xs text-neutral-500">
                        <span>Resp.: {it.responsavel}</span>
                        {it.prazo && <span>Prazo: {new Date(it.prazo).toLocaleDateString("pt-BR")}</span>}
                        {it.observacao && <span className="text-amber-500/80">{it.observacao}</span>}
                      </div>
                    </div>
                    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold border flex-shrink-0 ${cfg.cls}`}>
                      <Icon size={10} /> {cfg.label}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
};

export default Compliance;
