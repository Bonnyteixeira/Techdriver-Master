import { useState, useEffect, useCallback } from "react";
import { ArrowLeft, FileText, CheckCircle, XCircle, Clock, AlertTriangle, RefreshCw, Eye } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { listarMotoristas, type Motorista } from "../../../../services/motoristas.service";
import api from "../../../../services/api";

interface Documento {
  id: string;
  tipo: "CNH" | "CPF" | "COMPROVANTE_RESIDENCIA" | "FOTO_VEICULO" | "CRV" | "ANTECEDENTES";
  status: "PENDENTE" | "APROVADO" | "REJEITADO" | "EXPIRADO";
  url?: string;
  expiresAt?: string;
  observacao?: string;
  updatedAt: string;
}

interface MotoristaDoc extends Motorista {
  documentos?: Documento[];
}

const tipoLabel: Record<Documento["tipo"], string> = {
  CNH: "CNH",
  CPF: "CPF",
  COMPROVANTE_RESIDENCIA: "Comprovante de Residência",
  FOTO_VEICULO: "Foto do Veículo",
  CRV: "CRV / CRLV",
  ANTECEDENTES: "Certidão de Antecedentes",
};

const statusStyle: Record<Documento["status"], { label: string; cls: string; Icon: React.ElementType }> = {
  APROVADO:  { label: "Aprovado",  cls: "text-green-400 bg-green-900/20 border-green-800/40",  Icon: CheckCircle },
  PENDENTE:  { label: "Pendente",  cls: "text-amber-400 bg-amber-900/20 border-amber-800/40",  Icon: Clock },
  REJEITADO: { label: "Rejeitado", cls: "text-red-400 bg-red-900/20 border-red-800/40",        Icon: XCircle },
  EXPIRADO:  { label: "Expirado",  cls: "text-neutral-400 bg-neutral-800 border-neutral-700",  Icon: AlertTriangle },
};

const DocumentacaoMotoristas = () => {
  const navigate = useNavigate();
  const [motoristas, setMotoristas] = useState<MotoristaDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [selecionado, setSelecionado] = useState<MotoristaDoc | null>(null);
  const [busca, setBusca] = useState("");
  const [erro, setErro] = useState("");

  const carregar = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await listarMotoristas({ limit: 50 });
      setMotoristas(data);
    } catch {
      setErro("Falha ao carregar motoristas.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { carregar(); }, [carregar]);

  const verDocumentos = async (m: MotoristaDoc) => {
    if (m.documentos) { setSelecionado(m); return; }
    try {
      const { data } = await api.get(`/motoristas/${m.id}/documents`);
      const atualizado = { ...m, documentos: data.data ?? [] };
      setMotoristas(prev => prev.map(x => x.id === m.id ? atualizado : x));
      setSelecionado(atualizado);
    } catch {
      setSelecionado({ ...m, documentos: [] });
    }
  };

  const aprovarDoc = async (motoristaId: string, docId: string) => {
    try {
      await api.patch(`/motoristas/${motoristaId}/documents/${docId}/approve`);
      setMotoristas(prev => prev.map(m => m.id === motoristaId
        ? { ...m, documentos: m.documentos?.map(d => d.id === docId ? { ...d, status: "APROVADO" as const } : d) }
        : m
      ));
      if (selecionado?.id === motoristaId) {
        setSelecionado(prev => prev ? { ...prev, documentos: prev.documentos?.map(d => d.id === docId ? { ...d, status: "APROVADO" as const } : d) } : null);
      }
    } catch { /* best-effort */ }
  };

  const filtrados = motoristas.filter(m =>
    !busca || m.nome.toLowerCase().includes(busca.toLowerCase()) || m.cpf.includes(busca)
  );

  return (
    <div className="p-8 text-white">
      <button onClick={() => navigate(-1)} className="flex items-center gap-2 mb-6 text-neutral-300 hover:text-white transition-all">
        <ArrowLeft size={20} /> Voltar
      </button>

      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-3xl font-bold">Documentação</h1>
          <p className="text-neutral-400 text-sm mt-1">Visualize e aprove documentos dos motoristas.</p>
        </div>
        <button onClick={carregar} disabled={loading} className="flex items-center gap-2 px-4 py-2 text-sm bg-neutral-800 border border-neutral-700 text-neutral-300 rounded-lg hover:bg-neutral-700 transition disabled:opacity-40">
          <RefreshCw size={14} className={loading ? "animate-spin" : ""} /> Atualizar
        </button>
      </div>

      {erro && <div className="mb-4 px-4 py-3 bg-red-950/40 border border-red-800/50 rounded-lg text-red-400 text-sm">{erro}</div>}

      <div className="mb-4">
        <input value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar motorista por nome ou CPF..." className="bg-neutral-800 border border-neutral-700 rounded-lg px-4 py-2 text-sm text-white placeholder-neutral-500 focus:outline-none focus:border-blue-500 w-72" />
      </div>

      <div className="overflow-x-auto rounded-xl border border-neutral-800">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-neutral-800 bg-neutral-900/50">
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide">Nome</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide">CPF</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide">Status</th>
              <th className="text-left px-4 py-3 text-xs text-neutral-400 uppercase tracking-wide">Documentos</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={4} className="px-4 py-10 text-center text-neutral-500"><RefreshCw size={14} className="animate-spin inline mr-2" />Carregando...</td></tr>
            ) : filtrados.map(m => (
              <tr key={m.id} className="border-b border-neutral-800/50 hover:bg-neutral-800/30 transition-colors">
                <td className="px-4 py-3 font-medium">{m.nome}</td>
                <td className="px-4 py-3 font-mono text-xs text-neutral-300">{m.cpf}</td>
                <td className="px-4 py-3">
                  <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold border ${
                    m.status === "ATIVO" ? "text-green-400 bg-green-900/20 border-green-800/40" :
                    m.status === "PENDENTE" ? "text-amber-400 bg-amber-900/20 border-amber-800/40" :
                    "text-neutral-400 bg-neutral-800 border-neutral-700"
                  }`}>{m.status}</span>
                </td>
                <td className="px-4 py-3">
                  <button onClick={() => verDocumentos(m)} className="flex items-center gap-1.5 px-3 py-1.5 text-xs bg-neutral-800 border border-neutral-700 text-neutral-300 rounded-lg hover:bg-neutral-700 hover:text-white transition-all">
                    <Eye size={12} /> Ver Documentos
                  </button>
                </td>
              </tr>
            ))}
            {!loading && filtrados.length === 0 && (
              <tr><td colSpan={4} className="px-4 py-10 text-center text-neutral-500">Nenhum motorista encontrado.</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Modal documentos */}
      {selecionado && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4">
          <div className="bg-neutral-900 border border-neutral-800 rounded-2xl w-full max-w-2xl p-6">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-lg font-bold">{selecionado.nome}</h2>
                <p className="text-sm text-neutral-400">{selecionado.cpf} • {selecionado.cidade}/{selecionado.estado}</p>
              </div>
              <button onClick={() => setSelecionado(null)} className="text-neutral-500 hover:text-white transition-colors text-2xl leading-none">&times;</button>
            </div>

            {!selecionado.documentos || selecionado.documentos.length === 0 ? (
              <div className="flex flex-col items-center py-10 text-neutral-500">
                <FileText size={32} className="mb-2" />
                <p className="text-sm">Nenhum documento enviado ainda.</p>
              </div>
            ) : (
              <div className="space-y-3">
                {selecionado.documentos.map(doc => {
                  const cfg = statusStyle[doc.status];
                  const Icon = cfg.Icon;
                  return (
                    <div key={doc.id} className="flex items-center justify-between bg-neutral-800 rounded-xl px-4 py-3 border border-neutral-700">
                      <div className="flex items-center gap-3">
                        <FileText size={16} className="text-blue-400" />
                        <div>
                          <p className="text-sm font-medium">{tipoLabel[doc.tipo]}</p>
                          {doc.expiresAt && <p className="text-xs text-neutral-500">Validade: {new Date(doc.expiresAt).toLocaleDateString("pt-BR")}</p>}
                          {doc.observacao && <p className="text-xs text-neutral-400 italic">{doc.observacao}</p>}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold border ${cfg.cls}`}>
                          <Icon size={11} /> {cfg.label}
                        </span>
                        {doc.url && (
                          <a href={doc.url} target="_blank" rel="noreferrer" className="px-2 py-1 text-xs bg-neutral-700 rounded-lg text-neutral-300 hover:text-white hover:bg-neutral-600 transition-all">Ver</a>
                        )}
                        {doc.status === "PENDENTE" && (
                          <button onClick={() => aprovarDoc(selecionado.id, doc.id)} className="px-2 py-1 text-xs bg-green-800 text-green-200 rounded-lg hover:bg-green-700 transition-all">Aprovar</button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default DocumentacaoMotoristas;
