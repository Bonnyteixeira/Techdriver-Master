import React, { useState } from 'react';
import { useCarregamento } from '../../../../hooks/useCarregamento';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, RefreshCw, Users } from 'lucide-react';
import { useToast } from '../../../../components/ui/toast';
import { msgErroApi, progressaoService, ResumoProgressao } from '../../../../services/progressao.service';
import { BotaoSecundario, Cartao } from './shared';
import { dataHoraBR, TIPO_EVENTO } from './progressao.util';

const VisaoGeral: React.FC<{ tenantId?: string; versao: number }> = ({ tenantId, versao }) => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [r, setR] = useState<ResumoProgressao | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [reavaliando, setReavaliando] = useState(false);

  const { loading, recarregar: carregar } = useCarregamento(
    (ativo) => progressaoService.resumo(tenantId)
      .then((x) => { if (ativo()) { setR(x); setErro(null); } })
      .catch((e) => { if (ativo()) setErro(msgErroApi(e, 'Não foi possível carregar o resumo.')); }),
    [tenantId, versao],
  );

  const reavaliar = async () => {
    setReavaliando(true);
    try {
      const x = await progressaoService.reavaliarTenant(tenantId);
      toast({ variant: 'success', title: 'Reavaliação concluída', description: `${x.avaliados} motorista(s) avaliado(s), ${x.eventos} mudança(s).` });
      await carregar();
    } catch (e) {
      toast({ variant: 'destructive', title: 'Não foi possível reavaliar', description: msgErroApi(e, 'Tente novamente.') });
    } finally {
      setReavaliando(false);
    }
  };

  if (erro) return <Cartao><p className="text-sm text-red-300">{erro}</p></Cartao>;
  if (!r || (loading && r.motoristasAtivos === undefined)) return <Cartao><p className="text-sm text-neutral-500">Carregando...</p></Cartao>;

  return (
    <div className="space-y-6">
      {!r.progressaoAtiva && (
        <div className="rounded-lg border border-neutral-700 bg-neutral-900/60 p-4 text-sm text-neutral-300">
          A progressão está <strong>desligada</strong> nesta franquia: o despacho usa a categoria do veículo, como antes. Configure as categorias e ligue a progressão no topo da página.
        </div>
      )}
      {r.progressaoAtiva && !r.categoriaEntradaConfigurada && (
        <div className="rounded-lg border border-amber-800/40 bg-amber-950/20 p-4 text-sm text-amber-300">
          Nenhuma categoria de entrada definida (aba Requisitos por categoria).
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Cartao><p className="text-xs uppercase tracking-wide text-neutral-400">Motoristas ativos</p><p className="mt-2 text-2xl font-bold">{r.motoristasAtivos}</p></Cartao>
        <Cartao><p className="text-xs uppercase tracking-wide text-neutral-400">Em aviso (carência)</p><p className="mt-2 text-2xl font-bold text-amber-300">{r.avisos.length}</p></Cartao>
        <Cartao><p className="text-xs uppercase tracking-wide text-neutral-400">Categorias automáticas</p><p className="mt-2 text-2xl font-bold">{r.categorias.filter((c) => c.automatica).length}</p></Cartao>
        <Cartao>
          <p className="text-xs uppercase tracking-wide text-neutral-400">Última avaliação</p>
          <p className="mt-2 text-sm font-semibold">{dataHoraBR(r.ultimaAvaliacao)}</p>
          <BotaoSecundario className="mt-2" onClick={() => void reavaliar()} disabled={reavaliando || !r.progressaoAtiva}>
            <RefreshCw size={14} className={reavaliando ? 'animate-spin' : ''} /> Reavaliar agora
          </BotaoSecundario>
        </Cartao>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Cartao titulo="Motoristas por categoria">
          <table className="w-full text-sm">
            <thead className="text-left text-xs uppercase tracking-wide text-neutral-500">
              <tr><th className="pb-2">Categoria</th><th className="pb-2 text-right">Liberados</th><th className="pb-2 text-right">Em aviso</th><th className="pb-2 text-right">Removidos</th></tr>
            </thead>
            <tbody>
              {r.categorias.map((c) => (
                <tr key={c.categoriaId} className="border-t border-neutral-800">
                  <td className="py-2">{c.nome}{c.entrada && <span className="ml-2 rounded bg-sky-950/60 px-1.5 py-0.5 text-[10px] font-semibold text-sky-300">ENTRADA</span>}</td>
                  <td className="py-2 text-right font-semibold">{c.ativos}</td>
                  <td className="py-2 text-right text-amber-300">{c.emAviso}</td>
                  <td className="py-2 text-right text-neutral-400">{c.removidos}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Cartao>

        <Cartao titulo="Motoristas por nível" descricao={r.niveisAtivos ? undefined : 'Programa de níveis desligado.'}>
          <div className="space-y-3">
            {r.niveis.map((n) => {
              const total = Math.max(1, r.niveis.reduce((s, x) => s + x.motoristas, 0));
              return (
                <div key={n.codigo}>
                  <div className="mb-1 flex justify-between text-sm">
                    <span className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full" style={{ background: n.cor }} />{n.nome}</span>
                    <span className="text-neutral-400"><strong className="text-white">{n.motoristas}</strong> · {n.comBeneficio} com benefícios ativos</span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-neutral-800"><div className="h-full rounded-full" style={{ width: `${(n.motoristas / total) * 100}%`, background: n.cor }} /></div>
                </div>
              );
            })}
          </div>
        </Cartao>
      </div>

      <Cartao titulo={<span className="flex items-center gap-2"><AlertTriangle size={16} className="text-amber-300" />Motoristas em aviso</span>} descricao="Abaixo do padrão de uma categoria; perdem a categoria se a carência acabar sem recuperação.">
        {r.avisos.length === 0 ? <p className="text-sm text-neutral-500">Nenhum motorista em aviso.</p> : (
          <table className="w-full text-sm">
            <thead className="text-left text-xs uppercase tracking-wide text-neutral-500">
              <tr><th className="pb-2">Motorista</th><th className="pb-2">Categoria</th><th className="pb-2">Motivo</th><th className="pb-2 text-right">Carência restante</th></tr>
            </thead>
            <tbody>
              {r.avisos.map((a) => (
                <tr key={`${a.motoristaId}-${a.categoriaId}`} className="cursor-pointer border-t border-neutral-800 hover:bg-neutral-900/60" onClick={() => navigate(`/motoristas/${a.motoristaId}`)}>
                  <td className="py-2 font-semibold">{a.motorista}</td>
                  <td className="py-2">{a.categoria}</td>
                  <td className="py-2 text-neutral-400">{a.motivo ?? '—'}</td>
                  <td className="py-2 text-right text-amber-300">{a.corridasRestantes} corridas</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Cartao>

      <Cartao titulo={<span className="flex items-center gap-2"><Users size={16} />Últimas mudanças</span>}>
        {r.eventos.length === 0 ? <p className="text-sm text-neutral-500">Nenhuma mudança registrada ainda.</p> : (
          <ul className="divide-y divide-neutral-800 text-sm">
            {r.eventos.map((e) => (
              <li key={e.id} className="flex flex-col gap-1 py-2 sm:flex-row sm:items-center sm:gap-3">
                <span className="w-32 shrink-0 text-xs text-neutral-500">{dataHoraBR(e.createdAt)}</span>
                <span className={`w-32 shrink-0 text-xs font-semibold ${TIPO_EVENTO[e.tipo]?.cor ?? ''}`}>{TIPO_EVENTO[e.tipo]?.rotulo ?? e.tipo}</span>
                <button type="button" className="text-left font-semibold hover:underline" onClick={() => navigate(`/motoristas/${e.motoristaId}`)}>{e.motorista}</button>
                <span className="text-neutral-400">{e.descricao}</span>
              </li>
            ))}
          </ul>
        )}
      </Cartao>
    </div>
  );
};

export default VisaoGeral;
