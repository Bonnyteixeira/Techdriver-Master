import React, { useEffect, useState } from "react";
import { Percent, History } from "lucide-react";
import { Input } from "../../../../components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../../../../components/ui/select";
import {
  regrasOperacionaisService, OperationalRule, ModeloOperacao,
} from "../../../../services/gestao-operacional.service";
import api from "../../../../services/api";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { GestaoOperacionalPageHeader, GestaoOperacionalTopNav, SectionCard, StatTile, fmtBRL, fmtData } from "../../components/shared";
import CategoriaEscopoSelect, { useCategoriasCorrida, rotuloEscopo } from "../../components/CategoriaEscopoSelect";

const MODELOS: { value: ModeloOperacao; label: string }[] = [
  { value: "PERCENTUAL", label: "Percentual" }, { value: "ASSINATURA", label: "Assinatura" },
  { value: "DIARIA", label: "Diária" }, { value: "HIBRIDO", label: "Híbrido" },
];

interface Transacao { id: string; amount: number; type: string; description: string; createdAt: string }

const RepassesPage: React.FC = () => {
  const rede = useRedeVisao();
  const { categorias, carregando: catLoading, nomePorId } = useCategoriasCorrida(rede.tenantId);
  const [regras, setRegras] = useState<OperationalRule[]>([]);
  const [historico, setHistorico] = useState<Transacao[]>([]);
  const [loading, setLoading] = useState(true);

  const [categoria, setCategoria] = useState("");
  const [cidade, setCidade] = useState("");
  const [modelo, setModelo] = useState<ModeloOperacao>("PERCENTUAL");
  const [pMotorista, setPMotorista] = useState("80");
  const [pFranquia, setPFranquia] = useState("15");
  const [pMatriz, setPMatriz] = useState("5");
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");

  const carregar = () => {
    setLoading(true);
    Promise.all([
      regrasOperacionaisService.list(rede.tenantId),
      api.get("/wallets/transactions", { params: { tenantId: rede.tenantId, type: "COMISSAO", limit: 50 } }),
    ]).then(([r, tx]) => { setRegras(r); setHistorico(tx.data.data ?? []); }).finally(() => setLoading(false));
  };
  useEffect(carregar, [rede.tenantId]);

  const salvar = async () => {
    setErro("");
    const soma = Number(pMotorista) + Number(pFranquia) + Number(pMatriz);
    if (Math.abs(soma - 100) > 0.01) { setErro(`Os percentuais devem somar 100% (soma atual: ${soma}%)`); return; }
    setSalvando(true);
    try {
      await regrasOperacionaisService.upsert({
        categoria: categoria || null, cidade: cidade || null, modeloOperacao: modelo,
        percentualMotorista: Number(pMotorista), percentualFranquia: Number(pFranquia), percentualMatriz: Number(pMatriz),
      }, rede.tenantId);
      setCategoria(""); setCidade("");
      carregar();
    } finally {
      setSalvando(false);
    }
  };

  return (
    <div className="space-y-4 p-6 text-white">
      <GestaoOperacionalPageHeader title="Repasses" subtitle="Percentual de divisão entre motorista, franquia e Matriz — por tenant, categoria ou cidade." />
      <GestaoOperacionalTopNav />
      <RedeVisaoBar />

      <SectionCard title="Nova Regra de Repasse" description="Categoria/cidade em branco vale pra todos." accent="#0055FF">
        <div className="grid gap-3.5 sm:grid-cols-3">
          <CategoriaEscopoSelect value={categoria} onChange={setCategoria} categorias={categorias} carregando={catLoading} />
          <Input label="Cidade (opcional)" value={cidade} onChange={(e) => setCidade(e.target.value)} placeholder="Ex.: São Paulo" />
          <div>
            <label className="mb-1.5 block text-sm font-medium text-neutral-400">Modelo</label>
            <Select value={modelo} onValueChange={(v) => setModelo(v as ModeloOperacao)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{MODELOS.map((m) => <SelectItem key={m.value} value={m.value}>{m.label}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <Input label="% Motorista" value={pMotorista} onChange={(e) => setPMotorista(e.target.value)} />
          <Input label="% Franquia" value={pFranquia} onChange={(e) => setPFranquia(e.target.value)} />
          <Input label="% Matriz" value={pMatriz} onChange={(e) => setPMatriz(e.target.value)} />
        </div>
        {erro && <p className="mt-2 text-xs text-red-400">{erro}</p>}
        <button onClick={() => void salvar()} disabled={salvando} className="mt-4 rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1A6BFF] disabled:opacity-50">{salvando ? "Salvando..." : "Salvar Regra"}</button>
      </SectionCard>

      <SectionCard title="Regras Configuradas" accent="#FBBF24">
        <div className="overflow-x-auto rounded-xl border border-neutral-800">
          <table className="min-w-full text-left text-sm">
            <thead className="bg-neutral-900 text-xs uppercase tracking-[0.1em] text-neutral-500">
              <tr><th className="px-4 py-2.5">Escopo</th><th className="px-4 py-2.5">Modelo</th><th className="px-4 py-2.5 text-right">Motorista</th><th className="px-4 py-2.5 text-right">Franquia</th><th className="px-4 py-2.5 text-right">Matriz</th></tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={5} className="px-4 py-8 text-center text-neutral-500">Carregando...</td></tr>
              ) : regras.length === 0 ? (
                <tr><td colSpan={5} className="px-4 py-8 text-center text-neutral-500">Nenhuma regra configurada — usando o padrão de fábrica (80/15/5).</td></tr>
              ) : regras.map((r) => (
                <tr key={r.id} className="border-t border-neutral-800">
                  <td className="px-4 py-2.5 text-white">{rotuloEscopo(r.categoria, r.cidade, nomePorId)}</td>
                  <td className="px-4 py-2.5 text-neutral-400">{r.modeloOperacao}</td>
                  <td className="px-4 py-2.5 text-right text-neutral-300"><Percent size={11} className="mr-1 inline" />{r.percentualMotorista}%</td>
                  <td className="px-4 py-2.5 text-right text-neutral-300">{r.percentualFranquia}%</td>
                  <td className="px-4 py-2.5 text-right text-neutral-300">{r.percentualMatriz}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>

      <SectionCard title="Histórico de Repasses" description="Últimas comissões creditadas aos motoristas" accent="#34D399">
        <div className="space-y-1.5">
          {historico.length === 0 ? (
            <p className="py-6 text-center text-sm text-neutral-500">Nenhum repasse registrado ainda.</p>
          ) : historico.map((h) => (
            <div key={h.id} className="flex items-center justify-between rounded-lg border border-neutral-800 bg-neutral-950/60 px-3 py-2 text-sm">
              <div className="flex items-center gap-2 text-neutral-400"><History size={13} /> {h.description || "Comissão de corrida"} <span className="text-xs text-neutral-600">{fmtData(h.createdAt)}</span></div>
              <span className="font-semibold text-emerald-400">{fmtBRL(h.amount)}</span>
            </div>
          ))}
        </div>
      </SectionCard>
    </div>
  );
};

export default RepassesPage;
