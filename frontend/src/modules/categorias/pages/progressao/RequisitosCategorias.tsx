import React, { useState } from 'react';
import { useCarregamento } from '../../../../hooks/useCarregamento';
import { ChevronDown, ChevronUp, DoorOpen, Lock, Zap } from 'lucide-react';
import { useToast } from '../../../../components/ui/toast';
import {
  CriteriosDesempenho, msgErroApi, PoliticaProgressao, progressaoService, RequisitoCategoria, RequisitosVeiculo,
} from '../../../../services/progressao.service';
import { BotaoPrimario, Campo, CampoNumero, Cartao, EditorCriterios, inputCls } from './shared';
import { resumoCriterios } from './progressao.util';

const CARROCERIAS = [
  { v: 'COMPACTO', r: 'Compacto (hatch)' }, { v: 'SEDAN', r: 'Sedã' }, { v: 'SUV', r: 'SUV' },
  { v: 'MINIVAN', r: 'Minivan' }, { v: 'UTILITARIO', r: 'Utilitário' }, { v: 'MOTO', r: 'Moto' },
];

type Modo = 'ENTRADA' | 'PERFIL' | 'PERSONALIZADO' | 'MANUAL';

const listaTexto = (l?: string[]) => (l ?? []).join(', ');
const textoLista = (t: string) => t.split(',').map((x) => x.trim()).filter(Boolean);

const EditorCategoria: React.FC<{
  cat: RequisitoCategoria; politica: PoliticaProgressao; tenantId?: string; onSalvo: (c: RequisitoCategoria) => void;
}> = ({ cat, politica, tenantId, onSalvo }) => {
  const { toast } = useToast();
  const modoInicial: Modo = cat.entrada ? 'ENTRADA' : cat.personalizado ? 'PERSONALIZADO' : cat.perfilId ? 'PERFIL' : 'MANUAL';
  const [modo, setModo] = useState<Modo>(modoInicial);
  const [perfilId, setPerfilId] = useState(cat.perfilId ?? politica.perfis[0]?.id ?? '');
  const [crit, setCrit] = useState<CriteriosDesempenho>(cat.personalizado ?? cat.criteriosEfetivos ?? { minCorridas: 100, notaMin: 4.8, aceitacaoMin: 0, cancelamentoMax: 10, diasMin: 0 });
  const [veic, setVeic] = useState<RequisitosVeiculo>(cat.veiculo ?? {});
  const [modelos, setModelos] = useState(listaTexto(cat.veiculo?.modelosAceitos));
  const [cores, setCores] = useState(listaTexto(cat.veiculo?.coresAceitas));
  const [ordem, setOrdem] = useState(cat.ordem);
  const [salvando, setSalvando] = useState(false);

  const salvar = async () => {
    setSalvando(true);
    try {
      const r = await progressaoService.salvarCategoria(tenantId, cat.categoriaId, {
        entrada: modo === 'ENTRADA',
        perfilId: modo === 'PERFIL' ? perfilId : null,
        personalizado: modo === 'PERSONALIZADO' ? crit : null,
        veiculo: { anoMinimo: veic.anoMinimo || null, modelosAceitos: textoLista(modelos), coresAceitas: textoLista(cores), carroceriasAceitas: veic.carroceriasAceitas ?? [] },
        ordem,
      });
      onSalvo(r);
      toast({ variant: 'success', title: 'Requisitos salvos', description: `${cat.nome} — os motoristas serão reavaliados na próxima rodada (até 5 min).` });
    } catch (e) {
      toast({ variant: 'destructive', title: 'Não foi possível salvar', description: msgErroApi(e, 'Verifique os campos.') });
    } finally {
      setSalvando(false);
    }
  };

  const OPCOES: { m: Modo; t: string; d: string }[] = [
    { m: 'ENTRADA', t: 'Categoria de entrada', d: 'Todo motorista aprovado com veículo compatível já começa nela' },
    { m: 'PERFIL', t: 'Usar um perfil', d: 'Requisitos de um perfil (Regras de avaliação)' },
    { m: 'PERSONALIZADO', t: 'Requisitos próprios', d: 'Critérios exclusivos desta categoria' },
    { m: 'MANUAL', t: 'Só liberação manual', d: 'Sem promoção automática' },
  ];

  return (
    <div className="space-y-5 border-t border-neutral-800 pt-5">
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {OPCOES.map((o) => (
          <button
            key={o.m}
            type="button"
            onClick={() => setModo(o.m)}
            className={`rounded-lg border p-3 text-left transition ${modo === o.m ? 'border-[#0055FF] bg-blue-950/30' : 'border-neutral-800 bg-neutral-900/40 hover:border-neutral-600'}`}
          >
            <span className="block text-sm font-semibold text-white">{o.t}</span>
            <span className="mt-0.5 block text-xs text-neutral-400">{o.d}</span>
          </button>
        ))}
      </div>

      {modo === 'PERFIL' && (
        <div className="grid gap-3 sm:grid-cols-[260px_1fr] sm:items-end">
          <Campo rotulo="Perfil">
            <select className={inputCls} value={perfilId} onChange={(e) => setPerfilId(e.target.value)}>
              {politica.perfis.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
            </select>
          </Campo>
          <p className="pb-2 text-sm text-neutral-400">{resumoCriterios(politica.perfis.find((p) => p.id === perfilId) ?? null)}</p>
        </div>
      )}
      {modo === 'PERSONALIZADO' && <EditorCriterios valor={crit} onChange={setCrit} />}

      <div>
        <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-neutral-400">Requisitos do veículo</h3>
        <p className="mb-3 text-xs text-neutral-500">
          Moto só atende categoria de moto e carro só de carro (pelo tipo da categoria). Campos vazios não restringem. O veículo vinculado a esta categoria no cadastro sempre atende.
        </p>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <CampoNumero rotulo="Ano mínimo" valor={veic.anoMinimo ?? 0} onChange={(n) => setVeic({ ...veic, anoMinimo: n || null })} />
          <Campo rotulo="Modelos aceitos" ajuda="Separe por vírgula (ex.: Corolla, Civic, Sentra)">
            <input className={inputCls} value={modelos} onChange={(e) => setModelos(e.target.value)} />
          </Campo>
          <Campo rotulo="Cores aceitas" ajuda="Separe por vírgula (ex.: Preto, Prata)">
            <input className={inputCls} value={cores} onChange={(e) => setCores(e.target.value)} />
          </Campo>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {CARROCERIAS.map((c) => {
            const on = (veic.carroceriasAceitas ?? []).includes(c.v);
            return (
              <button
                key={c.v}
                type="button"
                onClick={() => setVeic({ ...veic, carroceriasAceitas: on ? (veic.carroceriasAceitas ?? []).filter((x) => x !== c.v) : [...(veic.carroceriasAceitas ?? []), c.v] })}
                className={`rounded-full border px-3 py-1 text-xs font-semibold transition ${on ? 'border-[#0055FF] bg-blue-950/40 text-blue-200' : 'border-neutral-700 bg-neutral-900 text-neutral-400 hover:text-white'}`}
              >
                {c.r}
              </button>
            );
          })}
          <span className="self-center text-xs text-neutral-500">Nenhuma marcada = qualquer carroceria</span>
        </div>
      </div>

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="w-40"><CampoNumero rotulo="Ordem na escada" valor={ordem} onChange={setOrdem} ajuda="Menor = mais básica" /></div>
        <BotaoPrimario onClick={() => void salvar()} disabled={salvando}>{salvando ? 'Salvando...' : 'Salvar categoria'}</BotaoPrimario>
      </div>
    </div>
  );
};

const RequisitosCategorias: React.FC<{ tenantId?: string; politica: PoliticaProgressao }> = ({ tenantId, politica }) => {
  const [lista, setLista] = useState<RequisitoCategoria[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [aberta, setAberta] = useState<string | null>(null);

  const { loading } = useCarregamento(
    (ativo) => progressaoService.categorias(tenantId)
      .then((l) => { if (ativo()) { setLista(l); setErro(null); } })
      .catch((e) => { if (ativo()) setErro(msgErroApi(e, 'Não foi possível carregar as categorias.')); }),
    [tenantId],
  );

  if (erro) return <Cartao><p className="text-sm text-red-300">{erro}</p></Cartao>;
  if (loading || !lista) return <Cartao><p className="text-sm text-neutral-500">Carregando categorias...</p></Cartao>;
  if (lista.length === 0) return <Cartao><p className="text-sm text-neutral-400">Nenhuma categoria ativa nesta franquia. Cadastre as categorias primeiro.</p></Cartao>;

  const semEntrada = !lista.some((c) => c.entrada);
  return (
    <div className="space-y-4">
      {semEntrada && (
        <div className="rounded-lg border border-amber-800/40 bg-amber-950/20 p-4 text-sm text-amber-300">
          Nenhuma categoria de entrada definida. Enquanto isso, cada motorista novo atende apenas a categoria do próprio veículo.
          Marque a categoria inicial (ex.: a mais básica) como <strong>Categoria de entrada</strong>.
        </div>
      )}
      {lista.map((c) => {
        const icone = c.entrada ? <DoorOpen size={16} className="text-sky-300" /> : c.criteriosEfetivos ? <Zap size={16} className="text-emerald-300" /> : <Lock size={16} className="text-neutral-400" />;
        const legenda = c.entrada ? 'Categoria de entrada' : c.criteriosEfetivos
          ? `${c.personalizado ? 'Requisitos próprios' : `Perfil ${politica.perfis.find((p) => p.id === c.perfilId)?.nome ?? c.perfilId}`}: ${resumoCriterios(c.criteriosEfetivos)}`
          : 'Só liberação manual';
        return (
          <Cartao key={c.categoriaId}>
            <button type="button" onClick={() => setAberta(aberta === c.categoriaId ? null : c.categoriaId)} className="flex w-full items-center gap-3 text-left">
              <span className="flex h-9 w-9 items-center justify-center rounded-lg border border-neutral-800 bg-neutral-900">{icone}</span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold text-white">{c.nome} <span className="ml-1 text-xs font-normal text-neutral-500">{c.vehicleType}</span></span>
                <span className="block truncate text-xs text-neutral-400">{legenda}</span>
              </span>
              <span className="hidden gap-3 text-xs text-neutral-400 md:flex">
                <span><strong className="text-white">{c.motoristas.ativos}</strong> liberados</span>
                <span><strong className="text-amber-300">{c.motoristas.emAviso}</strong> em aviso</span>
              </span>
              {aberta === c.categoriaId ? <ChevronUp size={18} className="text-neutral-400" /> : <ChevronDown size={18} className="text-neutral-400" />}
            </button>
            {aberta === c.categoriaId && (
              <div className="mt-4">
                <EditorCategoria
                  cat={c}
                  politica={politica}
                  tenantId={tenantId}
                  onSalvo={(r) => setLista((l) => (l ?? []).map((x) => (x.categoriaId === r.categoriaId ? r : x)).sort((a, b) => a.ordem - b.ordem || a.nome.localeCompare(b.nome)))}
                />
              </div>
            )}
          </Cartao>
        );
      })}
    </div>
  );
};

export default RequisitosCategorias;
