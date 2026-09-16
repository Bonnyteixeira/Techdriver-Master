import React, { useEffect, useState } from "react";
import { Trash2 } from "lucide-react";
import { Input } from "../../../../components/ui/input";
import { Checkbox } from "../../../../components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../../../../components/ui/select";
import {
  regrasOperacionaisService, OperationalRule, ModoSaque, TimingRepasse,
} from "../../../../services/gestao-operacional.service";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { GestaoOperacionalPageHeader, GestaoOperacionalTopNav, SectionCard } from "../../components/shared";
import CategoriaEscopoSelect, { useCategoriasCorrida, rotuloEscopo } from "../../components/CategoriaEscopoSelect";

const MODOS_SAQUE: { value: ModoSaque; label: string }[] = [
  { value: "MANUAL", label: "Manual" }, { value: "SEMIAUTOMATICO", label: "Semiautomático" }, { value: "AUTOMATICO", label: "Automático" },
];
const TIMINGS: { value: TimingRepasse; label: string }[] = [
  { value: "IMEDIATO", label: "Imediato" }, { value: "DIARIO", label: "Diário" }, { value: "SEMANAL", label: "Semanal" }, { value: "MENSAL", label: "Mensal" },
];

const RegrasOperacionaisPage: React.FC = () => {
  const rede = useRedeVisao();
  const { categorias, carregando: catLoading, nomePorId } = useCategoriasCorrida(rede.tenantId);
  const [regras, setRegras] = useState<OperationalRule[]>([]);
  const [loading, setLoading] = useState(true);

  const [categoria, setCategoria] = useState("");
  const [cidade, setCidade] = useState("");
  const [modoSaque, setModoSaque] = useState<ModoSaque>("MANUAL");
  const [limiteDiario, setLimiteDiario] = useState("");
  const [limiteSemanal, setLimiteSemanal] = useState("");
  const [limiteMensal, setLimiteMensal] = useState("");
  const [quantidadeMaxima, setQuantidadeMaxima] = useState("");
  const [horarioInicio, setHorarioInicio] = useState("");
  const [horarioFim, setHorarioFim] = useState("");
  const [valorMinimoAprovacao, setValorMinimoAprovacao] = useState("");
  const [timingRepasse, setTimingRepasse] = useState<TimingRepasse>("SEMANAL");
  const [bloqueioSemDocumento, setBloqueioSemDocumento] = useState(false);
  const [bloqueioAssinaturaVencida, setBloqueioAssinaturaVencida] = useState(false);
  const [bloqueioDiariaAtrasada, setBloqueioDiariaAtrasada] = useState(false);
  const [bloqueioContaSuspensa, setBloqueioContaSuspensa] = useState(true);
  const [salvando, setSalvando] = useState(false);

  const carregar = () => {
    setLoading(true);
    regrasOperacionaisService.list(rede.tenantId).then(setRegras).finally(() => setLoading(false));
  };
  useEffect(carregar, [rede.tenantId]);

  const num = (v: string) => (v === "" ? null : Number(v));

  const salvar = async () => {
    setSalvando(true);
    try {
      await regrasOperacionaisService.upsert({
        categoria: categoria || null, cidade: cidade || null,
        modoSaque, limiteDiario: num(limiteDiario), limiteSemanal: num(limiteSemanal), limiteMensal: num(limiteMensal),
        quantidadeMaximaSaques: num(quantidadeMaxima), horarioInicioSaque: horarioInicio || null, horarioFimSaque: horarioFim || null,
        valorMinimoAprovacao: num(valorMinimoAprovacao), timingRepasse,
        bloqueioSemDocumento, bloqueioAssinaturaVencida, bloqueioDiariaAtrasada, bloqueioContaSuspensa,
      }, rede.tenantId);
      setCategoria(""); setCidade("");
      carregar();
    } finally {
      setSalvando(false);
    }
  };

  const remover = async (id: string) => {
    if (!window.confirm("Remover esta regra?")) return;
    await regrasOperacionaisService.remove(id);
    carregar();
  };

  return (
    <div className="space-y-4 p-6 text-white">
      <GestaoOperacionalPageHeader title="Regras Operacionais" subtitle="O coração da Gestão Operacional — modo de saque, limites, aprovação, timing de repasse e bloqueios automáticos." />
      <GestaoOperacionalTopNav />
      <RedeVisaoBar />

      <SectionCard title="Nova Regra" description="Categoria/cidade em branco vale pra todos." accent="#0055FF">
        <div className="grid gap-3.5 sm:grid-cols-3">
          <CategoriaEscopoSelect value={categoria} onChange={setCategoria} categorias={categorias} carregando={catLoading} />
          <Input label="Cidade (opcional)" value={cidade} onChange={(e) => setCidade(e.target.value)} />
          <div>
            <label className="mb-1.5 block text-sm font-medium text-neutral-400">Modo de Saque</label>
            <Select value={modoSaque} onValueChange={(v) => setModoSaque(v as ModoSaque)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{MODOS_SAQUE.map((m) => <SelectItem key={m.value} value={m.value}>{m.label}</SelectItem>)}</SelectContent>
            </Select>
          </div>

          <Input label="Limite Diário (R$)" value={limiteDiario} onChange={(e) => setLimiteDiario(e.target.value)} placeholder="Sem limite" />
          <Input label="Limite Semanal (R$)" value={limiteSemanal} onChange={(e) => setLimiteSemanal(e.target.value)} placeholder="Sem limite" />
          <Input label="Limite Mensal (R$)" value={limiteMensal} onChange={(e) => setLimiteMensal(e.target.value)} placeholder="Sem limite" />

          <Input label="Quantidade Máxima de Saques" value={quantidadeMaxima} onChange={(e) => setQuantidadeMaxima(e.target.value)} placeholder="Sem limite" />
          <Input label="Horário Início" type="time" value={horarioInicio} onChange={(e) => setHorarioInicio(e.target.value)} />
          <Input label="Horário Fim" type="time" value={horarioFim} onChange={(e) => setHorarioFim(e.target.value)} />

          <Input label="Exigir aprovação acima de (R$)" value={valorMinimoAprovacao} onChange={(e) => setValorMinimoAprovacao(e.target.value)} placeholder="Sempre exigir" />
          <div>
            <label className="mb-1.5 block text-sm font-medium text-neutral-400">Timing de Repasse</label>
            <Select value={timingRepasse} onValueChange={(v) => setTimingRepasse(v as TimingRepasse)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{TIMINGS.map((t) => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}</SelectContent>
            </Select>
          </div>
        </div>

        <div className="mt-4">
          <p className="mb-2 text-xs uppercase tracking-[0.15em] text-neutral-500">Bloqueios Automáticos</p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-neutral-800 bg-neutral-950/60 px-3 py-2 text-xs text-neutral-300">
              <Checkbox checked={bloqueioSemDocumento} onCheckedChange={(v) => setBloqueioSemDocumento(!!v)} /> Sem documento
            </label>
            <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-neutral-800 bg-neutral-950/60 px-3 py-2 text-xs text-neutral-300">
              <Checkbox checked={bloqueioAssinaturaVencida} onCheckedChange={(v) => setBloqueioAssinaturaVencida(!!v)} /> Assinatura vencida
            </label>
            <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-neutral-800 bg-neutral-950/60 px-3 py-2 text-xs text-neutral-300">
              <Checkbox checked={bloqueioDiariaAtrasada} onCheckedChange={(v) => setBloqueioDiariaAtrasada(!!v)} /> Diária atrasada
            </label>
            <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-neutral-800 bg-neutral-950/60 px-3 py-2 text-xs text-neutral-300">
              <Checkbox checked={bloqueioContaSuspensa} onCheckedChange={(v) => setBloqueioContaSuspensa(!!v)} /> Conta suspensa
            </label>
          </div>
        </div>

        <button onClick={() => void salvar()} disabled={salvando} className="mt-4 rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1A6BFF] disabled:opacity-50">{salvando ? "Salvando..." : "Salvar Regra"}</button>
      </SectionCard>

      <SectionCard title="Regras Configuradas" accent="#FBBF24">
        <div className="overflow-x-auto rounded-xl border border-neutral-800">
          <table className="min-w-full text-left text-sm">
            <thead className="bg-neutral-900 text-xs uppercase tracking-[0.1em] text-neutral-500">
              <tr><th className="px-4 py-2.5">Escopo</th><th className="px-4 py-2.5">Modo Saque</th><th className="px-4 py-2.5">Timing Repasse</th><th className="px-4 py-2.5">Bloqueios Ativos</th><th className="px-4 py-2.5 text-right">Ações</th></tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={5} className="px-4 py-8 text-center text-neutral-500">Carregando...</td></tr>
              ) : regras.length === 0 ? (
                <tr><td colSpan={5} className="px-4 py-8 text-center text-neutral-500">Nenhuma regra configurada — usando o padrão de fábrica.</td></tr>
              ) : regras.map((r) => {
                const bloqueiosAtivos = [
                  r.bloqueioSemDocumento && "Sem documento", r.bloqueioAssinaturaVencida && "Assinatura vencida",
                  r.bloqueioDiariaAtrasada && "Diária atrasada", r.bloqueioContaSuspensa && "Conta suspensa",
                ].filter(Boolean).join(", ") || "Nenhum";
                return (
                  <tr key={r.id} className="border-t border-neutral-800">
                    <td className="px-4 py-2.5 text-white">{rotuloEscopo(r.categoria, r.cidade, nomePorId)}</td>
                    <td className="px-4 py-2.5 text-neutral-400">{r.modoSaque}</td>
                    <td className="px-4 py-2.5 text-neutral-400">{r.timingRepasse}</td>
                    <td className="px-4 py-2.5 text-neutral-400">{bloqueiosAtivos}</td>
                    <td className="px-4 py-2.5 text-right"><button onClick={() => void remover(r.id)} className="text-neutral-500 hover:text-red-400"><Trash2 size={15} /></button></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </SectionCard>
    </div>
  );
};

export default RegrasOperacionaisPage;
