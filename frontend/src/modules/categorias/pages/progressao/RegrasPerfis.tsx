import React, { useMemo, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import type { PerfilRequisitos, RegrasAvaliacao } from '../../../../services/progressao.service';
import {
  BotaoSalvar, BotaoSecundario, Campo, CampoNumero, Cartao, EditorCriterios, EditorSecaoProps, inputCls, SeloHeranca,
} from './shared';
import { personalizada, valorSecao } from './progressao.util';

const RegrasPerfis: React.FC<EditorSecaoProps> = ({ politica, salvar, salvando }) => {
  const avalOrig = valorSecao(politica, 'avaliacao');
  const perfisOrig = valorSecao(politica, 'perfis');
  const [aval, setAval] = useState<RegrasAvaliacao>(avalOrig);
  const [perfis, setPerfis] = useState<PerfilRequisitos[]>(perfisOrig);

  const avalAlterado = useMemo(() => JSON.stringify(aval) !== JSON.stringify(avalOrig), [aval, avalOrig]);
  const perfisAlterado = useMemo(() => JSON.stringify(perfis) !== JSON.stringify(perfisOrig), [perfis, perfisOrig]);
  const setA = (k: keyof RegrasAvaliacao) => (n: number) => setAval((a) => ({ ...a, [k]: n }));

  const novoPerfil = () => {
    let i = perfis.length + 1;
    while (perfis.some((p) => p.id === `PERFIL_${i}`)) i++;
    setPerfis([...perfis, { id: `PERFIL_${i}`, nome: `Perfil ${i}`, descricao: '', minCorridas: 50, notaMin: 4.8, aceitacaoMin: 0, cancelamentoMax: 10, diasMin: 0 }]);
  };

  return (
    <div className="space-y-6">
      <Cartao
        titulo="Regras de avaliação"
        descricao="Como o desempenho é medido e quanto tempo o motorista tem para se recuperar antes de perder uma categoria."
        acoes={<>
          <SeloHeranca escopo={politica.escopo} personalizada={personalizada(politica, 'avaliacao')} salvando={salvando} onRestaurar={() => void salvar({ avaliacao: null })} />
          <BotaoSalvar onClick={() => void salvar({ avaliacao: aval })} salvando={salvando} alterado={avalAlterado} />
        </>}
      >
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <CampoNumero rotulo="Nota: últimas avaliações" valor={aval.janelaAvaliacoes} onChange={setA('janelaAvaliacoes')} ajuda="A nota é a média das N avaliações mais recentes" />
          <CampoNumero rotulo="Taxas: janela de dias" valor={aval.janelaDias} onChange={setA('janelaDias')} sufixo="dias" ajuda="Aceitação e cancelamento dos últimos N dias" />
          <CampoNumero rotulo="Carência" valor={aval.carenciaCorridas} onChange={setA('carenciaCorridas')} sufixo="corridas" ajuda="Corridas para se recuperar depois do aviso; sem recuperar, perde a categoria" />
          <CampoNumero rotulo="Amostra mínima das taxas" valor={aval.minAmostraTaxas} onChange={setA('minAmostraTaxas')} ajuda="Abaixo disso, aceitação/cancelamento ainda não são cobrados" />
          <CampoNumero rotulo="Avaliações mínimas para a nota" valor={aval.minAvaliacoesNota} onChange={setA('minAvaliacoesNota')} ajuda="Abaixo disso, a nota ainda não é cobrada" />
        </div>
        <div className="mt-4 rounded-lg border border-neutral-800 bg-neutral-900/60 p-3 text-xs leading-relaxed text-neutral-400">
          <p><strong className="text-neutral-200">Aceitação</strong> = ofertas aceitas ÷ ofertas recebidas e respondidas (recusadas ou deixadas expirar). Oferta que outro motorista pegou antes não conta.</p>
          <p className="mt-1"><strong className="text-neutral-200">Cancelamento</strong> = corridas aceitas e depois canceladas pelo motorista ÷ corridas aceitas.</p>
          <p className="mt-1"><strong className="text-neutral-200">Promoção</strong> é automática quando todos os requisitos da categoria são cumpridos. Para <strong className="text-neutral-200">manter</strong> a categoria só contam nota, aceitação e cancelamento.</p>
        </div>
      </Cartao>

      <Cartao
        titulo="Perfis de requisitos"
        descricao="Modelos de requisitos que você aplica às categorias (ex.: Conforto, Premium). Uma categoria pode usar um perfil ou ter requisitos próprios."
        acoes={<>
          <SeloHeranca escopo={politica.escopo} personalizada={personalizada(politica, 'perfis')} salvando={salvando} onRestaurar={() => void salvar({ perfis: null })} />
          <BotaoSecundario onClick={novoPerfil}><Plus size={14} /> Novo perfil</BotaoSecundario>
          <BotaoSalvar onClick={() => void salvar({ perfis })} salvando={salvando} alterado={perfisAlterado} />
        </>}
      >
        <div className="space-y-4">
          {perfis.map((p, idx) => (
            <div key={idx} className="rounded-lg border border-neutral-800 bg-neutral-900/40 p-4">
              <div className="mb-3 grid gap-3 sm:grid-cols-[180px_1fr_1fr_auto] sm:items-end">
                <Campo rotulo="Código">
                  <input
                    className={inputCls}
                    value={p.id}
                    maxLength={30}
                    onChange={(e) => setPerfis(perfis.map((x, i) => (i === idx ? { ...x, id: e.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, '') } : x)))}
                  />
                </Campo>
                <Campo rotulo="Nome">
                  <input className={inputCls} value={p.nome} maxLength={40} onChange={(e) => setPerfis(perfis.map((x, i) => (i === idx ? { ...x, nome: e.target.value } : x)))} />
                </Campo>
                <Campo rotulo="Descrição">
                  <input className={inputCls} value={p.descricao ?? ''} maxLength={160} onChange={(e) => setPerfis(perfis.map((x, i) => (i === idx ? { ...x, descricao: e.target.value } : x)))} />
                </Campo>
                <button
                  type="button"
                  onClick={() => setPerfis(perfis.filter((_, i) => i !== idx))}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-neutral-700 text-neutral-400 transition hover:border-red-700 hover:text-red-300"
                  title="Remover perfil (não pode estar em uso por uma categoria)"
                >
                  <Trash2 size={15} />
                </button>
              </div>
              <EditorCriterios valor={p} onChange={(c) => setPerfis(perfis.map((x, i) => (i === idx ? { ...x, ...c } : x)))} />
            </div>
          ))}
        </div>
      </Cartao>
    </div>
  );
};

export default RegrasPerfis;
