import React, { useEffect, useState } from "react";
import { CheckCircle2, Clock3, Sparkles, Info } from "lucide-react";
import { Link } from "react-router-dom";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { Input } from "../../../../components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../../../../components/ui/select";
import {
  metodosService, MetodosConfig, METODOS, CRITERIOS_FILA_ROTATIVA, MetodoDistribuicao,
} from "../../../../services/central-despacho-mock.service";
import { CentralDespachoPageHeader, CentralDespachoTopNav, SectionCard, Toggle } from "../../components/shared";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";

const MetodosDistribuicao: React.FC = () => {
  const rede = useRedeVisao();
  const [config, setConfig] = useState<MetodosConfig | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [salvo, setSalvo] = useState(false);
  const [erroSalvar, setErroSalvar] = useState<string | null>(null);

  useEffect(() => { metodosService.get(rede.tenantId).then(setConfig); }, [rede.tenantId]);

  const salvar = async () => {
    if (!config) return;
    setSalvando(true);
    setErroSalvar(null);
    try {
      const novo = await metodosService.update(rede.tenantId, config);
      setConfig(novo);
      setSalvo(true);
      setTimeout(() => setSalvo(false), 2500);
    } catch (err: any) {
      // O backend rejeita (403) metodoAtivo=ESPECIFICO quando o papel de quem
      // salva não está autorizado em "Quem pode utilizar".
      setErroSalvar(err?.response?.data?.message ?? err?.message ?? "Não foi possível salvar as configurações.");
    } finally {
      setSalvando(false);
    }
  };

  if (!config) {
    return (
      <div className="space-y-4 p-6 text-white">
        <CentralDespachoPageHeader title="Métodos de Distribuição" />
        <CentralDespachoTopNav />
        <p className="py-10 text-center text-neutral-500">Carregando...</p>
      </div>
    );
  }

  return (
    <div className="space-y-4 p-6 text-white">
      <CentralDespachoPageHeader title="Métodos de Distribuição" subtitle="Configure como as corridas são oferecidas aos motoristas." />
      <CentralDespachoTopNav />
      <RedeVisaoBar />

      <SectionCard title="Método Ativo" description="Método principal utilizado pela operação quando a categoria não define um método próprio.">
        <Select value={config.metodoAtivo} onValueChange={(v) => setConfig({ ...config, metodoAtivo: v as MetodoDistribuicao })}>
          <SelectTrigger><SelectValue /></SelectTrigger>
          <SelectContent>
            {METODOS.filter((m) => !m.futuro).map((m) => <SelectItem key={m.value} value={m.value}>{m.label}</SelectItem>)}
          </SelectContent>
        </Select>
        <div className="mt-3 flex items-start gap-2 rounded-lg border border-sky-800/40 bg-sky-500/10 px-3.5 py-2.5 text-xs text-sky-300">
          <Info size={14} className="mt-0.5 shrink-0" />
          Para usar um método diferente em uma categoria específica, configure em{" "}
          <Link to="/central-despacho/categorias" className="font-semibold underline">Regras por Categoria</Link>. A regra da categoria tem precedência sobre o método ativo.
        </div>
      </SectionCard>

      <SectionCard title="Oferta Aberta (Quem Aceita Primeiro)" description={METODOS[0].descricao}>
        <div className="divide-y divide-neutral-800">
          <div className="flex items-center justify-between gap-4 py-3">
            <p className="text-sm font-semibold text-white">Ativo</p>
            <Toggle ativo={config.ofertaAberta.ativo} onChange={(v) => setConfig({ ...config, ofertaAberta: { ...config.ofertaAberta, ativo: v } })} />
          </div>
        </div>
        <div className="mt-3 grid gap-3.5 sm:grid-cols-2">
          <Input label="Quantidade Máxima de Motoristas" type="number" min={1} value={config.ofertaAberta.maxMotoristas} onChange={(e) => setConfig({ ...config, ofertaAberta: { ...config.ofertaAberta, maxMotoristas: Number(e.target.value) } })} />
          <Input label="Tempo de Aceite (segundos)" type="number" min={1} value={config.ofertaAberta.tempoAceiteSeg} onChange={(e) => setConfig({ ...config, ofertaAberta: { ...config.ofertaAberta, tempoAceiteSeg: Number(e.target.value) } })} />
          <Input label="Intervalo de Expansão (segundos)" type="number" min={1} value={config.ofertaAberta.intervaloExpansaoSeg} onChange={(e) => setConfig({ ...config, ofertaAberta: { ...config.ofertaAberta, intervaloExpansaoSeg: Number(e.target.value) } })} />
          <Input label="Raio Máximo (km)" type="number" min={1} value={config.ofertaAberta.raioMaximoKm} onChange={(e) => setConfig({ ...config, ofertaAberta: { ...config.ofertaAberta, raioMaximoKm: Number(e.target.value) } })} />
        </div>
        <div className="mt-3 flex items-center justify-between gap-4 rounded-lg border border-neutral-800 bg-neutral-950/60 px-3.5 py-2.5">
          <p className="text-sm font-semibold text-white">Expandir Busca Automaticamente</p>
          <Toggle ativo={config.ofertaAberta.expandirAutomaticamente} onChange={(v) => setConfig({ ...config, ofertaAberta: { ...config.ofertaAberta, expandirAutomaticamente: v } })} />
        </div>
      </SectionCard>

      <SectionCard title="Proximidade" description={METODOS[1].descricao}>
        <div className="grid gap-3.5 sm:grid-cols-2">
          <Input label="Raio Inicial (km)" type="number" min={0} step="0.5" value={config.proximidade.raioInicialKm} onChange={(e) => setConfig({ ...config, proximidade: { ...config.proximidade, raioInicialKm: Number(e.target.value) } })} />
          <Input label="Tempo de Aceite (segundos)" type="number" min={1} value={config.proximidade.tempoAceiteSeg} onChange={(e) => setConfig({ ...config, proximidade: { ...config.proximidade, tempoAceiteSeg: Number(e.target.value) } })} />
          <Input label="Incremento de Raio (km)" type="number" min={0.5} step="0.5" value={config.proximidade.incrementoRaioKm} onChange={(e) => setConfig({ ...config, proximidade: { ...config.proximidade, incrementoRaioKm: Number(e.target.value) } })} />
          <Input label="Raio Máximo (km)" type="number" min={1} value={config.proximidade.raioMaximoKm} onChange={(e) => setConfig({ ...config, proximidade: { ...config.proximidade, raioMaximoKm: Number(e.target.value) } })} />
        </div>
        <div className="mt-3 flex items-center justify-between gap-4 rounded-lg border border-neutral-800 bg-neutral-950/60 px-3.5 py-2.5">
          <p className="text-sm font-semibold text-white">Expandir Automaticamente</p>
          <Toggle ativo={config.proximidade.expandirAutomaticamente} onChange={(v) => setConfig({ ...config, proximidade: { ...config.proximidade, expandirAutomaticamente: v } })} />
        </div>
      </SectionCard>

      <SectionCard title="Fila Rotativa" description={METODOS[2].descricao}>
        <label className="mb-1.5 block text-sm font-medium text-neutral-400">Critério</label>
        <Select value={config.filaRotativa.criterio} onValueChange={(v) => setConfig({ ...config, filaRotativa: { ...config.filaRotativa, criterio: v as typeof config.filaRotativa.criterio } })}>
          <SelectTrigger><SelectValue /></SelectTrigger>
          <SelectContent>
            {CRITERIOS_FILA_ROTATIVA.map((c) => <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>)}
          </SelectContent>
        </Select>
      </SectionCard>

      <SectionCard title="Motorista Favorito" description={METODOS[3].descricao}>
        <div className="flex items-center justify-between gap-4 py-1">
          <p className="text-sm font-semibold text-white">Ativar Funcionalidade</p>
          <Toggle ativo={config.favorito.ativo} onChange={(v) => setConfig({ ...config, favorito: { ...config.favorito, ativo: v } })} />
        </div>
        <div className="mt-3 grid gap-3.5 sm:grid-cols-2">
          <Input label="Tempo de Prioridade (segundos)" type="number" min={1} value={config.favorito.tempoPrioridadeSeg} onChange={(e) => setConfig({ ...config, favorito: { ...config.favorito, tempoPrioridadeSeg: Number(e.target.value) } })} disabled={!config.favorito.ativo} />
          <div>
            <label className="mb-1.5 block text-sm font-medium text-neutral-400">Após Tempo Esgotado</label>
            <Select value={config.favorito.aposTempoEsgotado} onValueChange={(v) => setConfig({ ...config, favorito: { ...config.favorito, aposTempoEsgotado: v as typeof config.favorito.aposTempoEsgotado } })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="OFERTA_ABERTA">Oferta Aberta</SelectItem>
                <SelectItem value="PROXIMIDADE">Proximidade</SelectItem>
                <SelectItem value="FILA_ROTATIVA">Fila Rotativa</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
        <p className="mt-3 flex items-start gap-2 text-xs text-neutral-500">
          <Info size={13} className="mt-0.5 shrink-0" />
          O passageiro ainda não escolhe motorista preferencial no app — enquanto isso, este método usa diretamente o algoritmo definido em "Após Tempo Esgotado".
        </p>
      </SectionCard>

      <SectionCard title="Motorista Específico" description={METODOS[4].descricao}>
        <p className="mb-2 text-xs uppercase tracking-[0.15em] text-neutral-500">Quem pode utilizar</p>
        <p className="mb-2 text-xs text-neutral-500">Controla quem pode salvar este método como ativo (aqui ou numa Regra por Categoria). "Utilizar" = configurar, não atribuir manualmente uma corrida a um motorista específico — esse fluxo ainda não existe no produto.</p>
        <div className="grid gap-2 sm:grid-cols-2">
          <div className="flex items-center justify-between gap-3 rounded-lg border border-neutral-800 bg-neutral-950/60 px-3.5 py-2.5">
            <p className="text-sm text-white">Franquia</p>
            <Toggle ativo={config.especifico.permiteFranquia} onChange={(v) => setConfig({ ...config, especifico: { ...config.especifico, permiteFranquia: v } })} />
          </div>
          <div className="flex items-center justify-between gap-3 rounded-lg border border-neutral-800 bg-neutral-950/60 px-3.5 py-2.5">
            <p className="text-sm text-white">Matriz</p>
            <Toggle ativo={config.especifico.permiteMatriz} onChange={(v) => setConfig({ ...config, especifico: { ...config.especifico, permiteMatriz: v } })} />
          </div>
        </div>
      </SectionCard>

      <SectionCard title="Distribuição Inteligente" description={METODOS[5].descricao}>
        <div className="flex items-center gap-2 rounded-lg border border-purple-800/40 bg-purple-500/5 px-3.5 py-3 text-sm text-neutral-300">
          <Sparkles size={15} className="text-purple-400" /> Motor ativo: pontua cada motorista elegível por 60% proximidade + 40% avaliação e convoca o melhor colocado. Sem parâmetros adicionais — selecione-o como Método Ativo (acima) ou numa Regra por Categoria.
        </div>
      </SectionCard>

      <div className="flex flex-wrap items-center gap-3">
        <button onClick={() => void salvar()} disabled={salvando} className="rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF] disabled:opacity-50">{salvando ? "Salvando..." : "Salvar Configurações"}</button>
        {salvo && <span className="flex items-center gap-1.5 text-sm text-emerald-400"><CheckCircle2 size={16} /> Configurações salvas.</span>}
        {erroSalvar && <span className="text-sm text-red-400">{erroSalvar}</span>}
        <span className="flex items-center gap-1.5 text-xs text-neutral-600"><Clock3 size={12} /> Alterações aplicadas imediatamente para {rede.isMaster && !rede.tenantId ? "toda a rede" : "esta franquia"}.</span>
      </div>
    </div>
  );
};

export default MetodosDistribuicao;
