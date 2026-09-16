import React, { useCallback, useEffect, useState } from "react";
import { Copy, Send, X, Mail, Clock, CheckCircle2, XCircle } from "lucide-react";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { fmtDateTime } from "../../../../lib/utils";
import { ContabPageHeader, ContabTopNav, SectionCard, StatTile } from "../../components/shared";
import { convitesContabeisService, ConviteContabil } from "../../../../services/contabilidade-mock.service";

// GATE 7.3 (R-5) — tela da FRANQUIA para convidar escritórios de contabilidade.
// O backend gera o token (SHA-256 no banco); aqui a franquia repassa o link ao
// escritório, que aceita pelo Portal Contábil.
const PERMS_PADRAO = {
  controladoria: { view: true },
  documentos: { view: true, download: true },
  solicitacoes: { view: true, create: true },
  pacotes: { view: true, create: true },
  exportacoes: { view: true, create: true, download: true },
  auditoria: { view: true },
};

const STATUS_COR: Record<string, string> = {
  PENDENTE: "bg-blue-500/15 text-blue-300",
  ACEITO: "bg-emerald-500/15 text-emerald-300",
  EXPIRADO: "bg-neutral-700/40 text-neutral-400",
  CANCELADO: "bg-neutral-700/40 text-neutral-500",
  RECUSADO: "bg-red-500/15 text-red-300",
};

const Convites: React.FC = () => {
  const rede = useRedeVisao();
  const [lista, setLista] = useState<ConviteContabil[]>([]);
  const [loading, setLoading] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [form, setForm] = useState({ cnpj: "", emailConvidado: "", razaoSocial: "" });
  const [enviando, setEnviando] = useState(false);
  const [tokenGerado, setTokenGerado] = useState<{ email: string; link: string } | null>(null);

  const carregar = useCallback(() => {
    setLoading(true); setErro(null);
    convitesContabeisService.list(rede.tenantId ?? undefined)
      .then(setLista)
      .catch((e) => setErro(e?.response?.data?.message ?? "Selecione uma franquia para gerenciar convites."))
      .finally(() => setLoading(false));
  }, [rede.tenantId]);
  useEffect(() => { carregar(); }, [carregar]);

  const criar = async (e: React.FormEvent) => {
    e.preventDefault();
    setEnviando(true); setErro(null);
    try {
      const r = await convitesContabeisService.criar(
        { cnpj: form.cnpj, emailConvidado: form.emailConvidado, razaoSocial: form.razaoSocial || undefined, permissoes: PERMS_PADRAO },
        rede.tenantId ?? undefined,
      );
      const link = `${window.location.origin}/portal-contabil/convite?token=${r.token}`;
      setTokenGerado({ email: form.emailConvidado, link });
      setForm({ cnpj: "", emailConvidado: "", razaoSocial: "" });
      carregar();
    } catch (err) {
      setErro((err as { response?: { data?: { message?: string } } })?.response?.data?.message ?? "Falha ao criar convite.");
    } finally { setEnviando(false); }
  };

  const cancelar = async (id: string) => {
    await convitesContabeisService.cancelar(id, rede.tenantId ?? undefined);
    carregar();
  };

  const pendentes = lista.filter((c) => c.status === "PENDENTE").length;
  const aceitos = lista.filter((c) => c.status === "ACEITO").length;
  const encerrados = lista.filter((c) => ["EXPIRADO", "CANCELADO", "RECUSADO"].includes(c.status)).length;

  return (
    <div className="space-y-6 p-6 text-white">
      <ContabPageHeader title="Convites" subtitle="Convide um escritório de contabilidade para atender esta franquia. O escritório aceita pelo Portal Contábil e passa a enxergar os dados oficiais autorizados." />
      <ContabTopNav />
      <RedeVisaoBar />

      <div className="grid grid-cols-2 gap-5 sm:grid-cols-4">
        <StatTile icon={<Mail size={18} />} label="Convites Emitidos" value={loading ? "—" : lista.length} accent="#3C82FF" />
        <StatTile icon={<Clock size={18} />} label="Pendentes" value={loading ? "—" : pendentes} accent="#F59E0B" />
        <StatTile icon={<CheckCircle2 size={18} />} label="Aceitos" value={loading ? "—" : aceitos} accent="#22C55E" />
        <StatTile icon={<XCircle size={18} />} label="Encerrados" value={loading ? "—" : encerrados} accent="#A3A3A3" />
      </div>

      <SectionCard title="Novo convite" accent="#3C82FF">
        <form onSubmit={criar} className="grid gap-3 sm:grid-cols-3">
          <input required value={form.cnpj} onChange={(e) => setForm({ ...form, cnpj: e.target.value })} placeholder="CNPJ do escritório"
            className="rounded-md border border-neutral-700 bg-neutral-950 px-3 py-2 text-sm" />
          <input required type="email" value={form.emailConvidado} onChange={(e) => setForm({ ...form, emailConvidado: e.target.value })} placeholder="E-mail do responsável"
            className="rounded-md border border-neutral-700 bg-neutral-950 px-3 py-2 text-sm" />
          <input value={form.razaoSocial} onChange={(e) => setForm({ ...form, razaoSocial: e.target.value })} placeholder="Razão social (opcional)"
            className="rounded-md border border-neutral-700 bg-neutral-950 px-3 py-2 text-sm" />
          <button disabled={enviando} className="inline-flex items-center justify-center gap-1.5 rounded-md bg-[#0055FF] px-4 py-2 text-sm font-semibold hover:bg-[#1A6BFF] disabled:opacity-40 sm:col-span-1">
            <Send size={14} /> {enviando ? "Enviando…" : "Gerar convite"}
          </button>
        </form>
        {erro && <p className="mt-2 text-xs text-red-400">{erro}</p>}
        {tokenGerado && (
          <div className="mt-3 rounded-lg border border-emerald-800 bg-emerald-950/30 p-3 text-xs">
            <p className="text-emerald-300">Convite gerado para <b>{tokenGerado.email}</b>. Repasse o link ao escritório:</p>
            <div className="mt-1.5 flex items-center gap-2">
              <code className="flex-1 truncate rounded bg-black/40 px-2 py-1 text-neutral-300">{tokenGerado.link}</code>
              <button onClick={() => navigator.clipboard?.writeText(tokenGerado.link)} className="rounded border border-neutral-700 p-1.5 hover:bg-neutral-800"><Copy size={13} /></button>
            </div>
          </div>
        )}
      </SectionCard>

      <SectionCard title="Convites emitidos" className="overflow-x-auto">
        {loading ? (
          <div className="p-8 text-center text-sm text-neutral-500">Carregando…</div>
        ) : lista.length === 0 ? (
          <div className="p-8 text-center text-sm text-neutral-500">Nenhum convite emitido por esta franquia.</div>
        ) : (
          <table className="w-full text-sm">
            <thead><tr className="border-b border-neutral-800 text-left text-xs uppercase text-neutral-500">
              <th className="p-3">CNPJ</th><th className="p-3">E-mail</th><th className="p-3">Status</th><th className="p-3">Expira</th><th className="p-3">Criado</th><th className="p-3"></th>
            </tr></thead>
            <tbody>
              {lista.map((c) => (
                <tr key={c.id} className="border-b border-neutral-800/50">
                  <td className="p-3 font-mono text-xs text-neutral-300">{c.cnpjNormalizado}</td>
                  <td className="p-3 text-neutral-300">{c.emailConvidado}</td>
                  <td className="p-3"><span className={`rounded px-2 py-0.5 text-[11px] font-semibold ${STATUS_COR[c.status]}`}>{c.status}</span></td>
                  <td className="p-3 text-neutral-500">{fmtDateTime(c.expiraEm)}</td>
                  <td className="p-3 text-neutral-500">{fmtDateTime(c.criadoEm)}</td>
                  <td className="p-3 text-right">
                    {c.status === "PENDENTE" && (
                      <button onClick={() => cancelar(c.id)} className="inline-flex items-center gap-1 rounded-md border border-neutral-700 px-2 py-1 text-xs text-neutral-300 hover:bg-neutral-800">
                        <X size={12} /> Cancelar
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </SectionCard>
    </div>
  );
};

export default Convites;
