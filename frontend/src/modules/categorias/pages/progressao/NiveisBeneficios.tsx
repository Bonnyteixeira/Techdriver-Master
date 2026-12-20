import React, { useMemo, useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import { Switch } from '../../../../components/ui/switch';
import type { ConfigNiveis, NivelFidelidade } from '../../../../services/progressao.service';
import {
  BotaoSalvar, BotaoSecundario, Campo, CampoNumero, Cartao, EditorSecaoProps, inputCls, SeloHeranca,
} from './shared';
import { personalizada, valorSecao } from './progressao.util';

const CICLOS = [1, 2, 3, 4, 6, 12];

const NiveisBeneficios: React.FC<EditorSecaoProps> = ({ politica, salvar, salvando }) => {
  const orig = valorSecao(politica, 'niveis');
  const [cfg, setCfg] = useState<ConfigNiveis>(orig);
  const [novaVantagem, setNovaVantagem] = useState<Record<number, string>>({});
  const alterado = useMemo(() => JSON.stringify(cfg) !== JSON.stringify(orig), [cfg, orig]);

  const setNivel = (idx: number, patch: Partial<NivelFidelidade>) =>
    setCfg((c) => ({ ...c, lista: c.lista.map((n, i) => (i === idx ? { ...n, ...patch } : n)) }));
  const setBenef = (idx: number, patch: Partial<NivelFidelidade['beneficios']>) =>
    setCfg((c) => ({ ...c, lista: c.lista.map((n, i) => (i === idx ? { ...n, beneficios: { ...n.beneficios, ...patch } } : n)) }));

  const adicionar = () => {
    const ultimo = cfg.lista[cfg.lista.length - 1];
    let i = cfg.lista.length + 1;
    while (cfg.lista.some((n) => n.codigo === `NIVEL_${i}`)) i++;
    setCfg({
      ...cfg,
      lista: [...cfg.lista, {
        codigo: `NIVEL_${i}`, nome: `Nível ${i}`, cor: '#6366F1', pontosMin: (ultimo?.pontosMin ?? 0) + 500,
        aceitacaoMin: ultimo?.aceitacaoMin ?? 0, cancelamentoMax: ultimo?.cancelamentoMax ?? 100, notaMin: ultimo?.notaMin ?? 0,
        beneficios: { prioridadeDespacho: 0, descontoComissaoPp: 0, vantagens: [] },
      }],
    });
  };

  const addVantagem = (idx: number) => {
    const t = (novaVantagem[idx] ?? '').trim();
    if (!t) return;
    setBenef(idx, { vantagens: [...cfg.lista[idx].beneficios.vantagens, t] });
    setNovaVantagem((v) => ({ ...v, [idx]: '' }));
  };

  return (
    <div className="space-y-6">
      <Cartao
        titulo="Programa de níveis"
        descricao="Motoristas somam pontos por corrida concluída no ciclo. Ao atingir um nível, ele fica garantido até o fim do ciclo seguinte. Os benefícios só valem enquanto aceitação, cancelamento e nota estiverem dentro da faixa do nível."
        acoes={<>
          <SeloHeranca escopo={politica.escopo} personalizada={personalizada(politica, 'niveis')} salvando={salvando} onRestaurar={() => void salvar({ niveis: null })} />
          <BotaoSalvar onClick={() => void salvar({ niveis: cfg })} salvando={salvando} alterado={alterado} />
        </>}
      >
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Campo rotulo="Programa ativo">
            <div className="flex h-[38px] items-center gap-3">
              <Switch checked={cfg.ativo} onCheckedChange={(v) => setCfg({ ...cfg, ativo: v })} />
              <span className="text-sm text-neutral-300">{cfg.ativo ? 'Ligado' : 'Desligado'}</span>
            </div>
          </Campo>
          <Campo rotulo="Duração do ciclo" ajuda="Ciclos alinhados ao calendário (ex.: trimestral = jan–mar, abr–jun…)">
            <select className={inputCls} value={cfg.cicloMeses} onChange={(e) => setCfg({ ...cfg, cicloMeses: Number(e.target.value) })}>
              {CICLOS.map((m) => <option key={m} value={m}>{m === 1 ? 'Mensal' : m === 3 ? 'Trimestral' : m === 6 ? 'Semestral' : m === 12 ? 'Anual' : `${m} meses`}</option>)}
            </select>
          </Campo>
          <CampoNumero rotulo="Pontos por corrida" valor={cfg.pontosPorCorrida} onChange={(n) => setCfg({ ...cfg, pontosPorCorrida: n })} decimal />
          <CampoNumero
            rotulo="Tolerância da prioridade" valor={cfg.toleranciaPrioridadeKm} onChange={(n) => setCfg({ ...cfg, toleranciaPrioridadeKm: n })} decimal sufixo="km"
            ajuda="A prioridade só desempata motoristas a distâncias parecidas — o passageiro nunca espera mais por causa dela"
          />
        </div>
      </Cartao>

      {cfg.lista.map((n, idx) => (
        <Cartao
          key={idx}
          titulo={<span className="flex items-center gap-2"><span className="h-3 w-3 rounded-full" style={{ background: n.cor }} />{n.nome || `Nível ${idx + 1}`}{idx === 0 && <span className="text-xs font-normal text-neutral-500">(nível base)</span>}</span>}
          acoes={idx > 0 ? (
            <BotaoSecundario onClick={() => setCfg({ ...cfg, lista: cfg.lista.filter((_, i) => i !== idx) })}><Trash2 size={14} /> Remover nível</BotaoSecundario>
          ) : undefined}
        >
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Campo rotulo="Código">
              <input className={inputCls} value={n.codigo} maxLength={30} onChange={(e) => setNivel(idx, { codigo: e.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, '') })} />
            </Campo>
            <Campo rotulo="Nome">
              <input className={inputCls} value={n.nome} maxLength={30} onChange={(e) => setNivel(idx, { nome: e.target.value })} />
            </Campo>
            <Campo rotulo="Cor">
              <div className="flex gap-2">
                <input type="color" value={n.cor} onChange={(e) => setNivel(idx, { cor: e.target.value.toUpperCase() })} className="h-[38px] w-12 cursor-pointer rounded-lg border border-neutral-700 bg-neutral-900" />
                <input className={inputCls} value={n.cor} maxLength={7} onChange={(e) => setNivel(idx, { cor: e.target.value })} />
              </div>
            </Campo>
            <CampoNumero rotulo="Pontos no ciclo" valor={n.pontosMin} onChange={(v) => setNivel(idx, { pontosMin: v })} disabled={idx === 0} ajuda={idx === 0 ? 'O nível base começa em 0' : undefined} />
          </div>

          <h3 className="mb-2 mt-5 text-xs font-semibold uppercase tracking-wide text-neutral-400">Para manter os benefícios</h3>
          <div className="grid gap-4 sm:grid-cols-3">
            <CampoNumero rotulo="Aceitação mínima" valor={n.aceitacaoMin} onChange={(v) => setNivel(idx, { aceitacaoMin: v })} sufixo="%" decimal />
            <CampoNumero rotulo="Cancelamento máximo" valor={n.cancelamentoMax} onChange={(v) => setNivel(idx, { cancelamentoMax: v })} sufixo="%" decimal />
            <CampoNumero rotulo="Nota mínima" valor={n.notaMin} onChange={(v) => setNivel(idx, { notaMin: v })} decimal />
          </div>

          <h3 className="mb-2 mt-5 text-xs font-semibold uppercase tracking-wide text-neutral-400">Benefícios</h3>
          <div className="grid gap-4 sm:grid-cols-2">
            <CampoNumero
              rotulo="Prioridade no despacho" valor={n.beneficios.prioridadeDespacho} onChange={(v) => setBenef(idx, { prioridadeDespacho: v })}
              ajuda="0 = sem prioridade. Maior número vence o empate de distância"
            />
            <CampoNumero
              rotulo="Desconto na comissão" valor={n.beneficios.descontoComissaoPp} onChange={(v) => setBenef(idx, { descontoComissaoPp: v })} decimal sufixo="p.p."
              ajuda="Pontos percentuais a menos na comissão de cada corrida (ex.: 20% − 2 p.p. = 18%)"
            />
          </div>
          <div className="mt-4">
            <span className="text-xs font-semibold uppercase tracking-wide text-neutral-400">Outras vantagens (exibidas no app)</span>
            <div className="mt-2 flex flex-wrap gap-2">
              {n.beneficios.vantagens.map((v, vi) => (
                <span key={vi} className="inline-flex items-center gap-1.5 rounded-full border border-neutral-700 bg-neutral-900 px-3 py-1 text-xs text-neutral-200">
                  {v}
                  <button type="button" onClick={() => setBenef(idx, { vantagens: n.beneficios.vantagens.filter((_, j) => j !== vi) })} className="text-neutral-500 hover:text-red-300"><X size={12} /></button>
                </span>
              ))}
            </div>
            <div className="mt-2 flex gap-2">
              <input
                className={inputCls}
                placeholder="Ex.: Desconto em parceiros de manutenção"
                maxLength={120}
                value={novaVantagem[idx] ?? ''}
                onChange={(e) => setNovaVantagem((x) => ({ ...x, [idx]: e.target.value }))}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addVantagem(idx); } }}
              />
              <BotaoSecundario onClick={() => addVantagem(idx)}><Plus size={14} /> Adicionar</BotaoSecundario>
            </div>
          </div>
        </Cartao>
      ))}

      <div className="flex flex-wrap justify-between gap-3">
        <BotaoSecundario onClick={adicionar} disabled={cfg.lista.length >= 10}><Plus size={14} /> Adicionar nível</BotaoSecundario>
        <BotaoSalvar onClick={() => void salvar({ niveis: cfg })} salvando={salvando} alterado={alterado} />
      </div>
    </div>
  );
};

export default NiveisBeneficios;
