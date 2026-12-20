import React, { useCallback, useState } from 'react';
import { useCarregamento } from '../../../../hooks/useCarregamento';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Award, Gauge, Layers, ListChecks } from 'lucide-react';
import RedeVisaoBar from '../../../../components/RedeVisaoBar';
import AvisoFranquiaObrigatoria from '../../../../components/AvisoFranquiaObrigatoria';
import { Switch } from '../../../../components/ui/switch';
import { useToast } from '../../../../components/ui/toast';
import { useRedeVisao } from '../../../../contexts/RedeVisaoContext';
import { msgErroApi, progressaoService, RespostaPolitica, SecaoPolitica } from '../../../../services/progressao.service';
import VisaoGeral from './VisaoGeral';
import RequisitosCategorias from './RequisitosCategorias';
import RegrasPerfis from './RegrasPerfis';
import NiveisBeneficios from './NiveisBeneficios';
import { Cartao, SeloHeranca } from './shared';
import { personalizada } from './progressao.util';

type Aba = 'visao' | 'categorias' | 'regras' | 'niveis';

const ABAS: { id: Aba; rotulo: string; icone: React.ReactNode; precisaFranquia: boolean }[] = [
  { id: 'visao', rotulo: 'Visão geral', icone: <Gauge size={15} />, precisaFranquia: true },
  { id: 'categorias', rotulo: 'Requisitos por categoria', icone: <Layers size={15} />, precisaFranquia: true },
  { id: 'regras', rotulo: 'Regras e perfis', icone: <ListChecks size={15} />, precisaFranquia: false },
  { id: 'niveis', rotulo: 'Níveis e benefícios', icone: <Award size={15} />, precisaFranquia: false },
];

// Progressão de motoristas: categoria de entrada → promoção automática por
// desempenho → aviso e carência → rebaixamento; mais o programa de níveis com
// benefícios. "Toda a Rede" (Matriz) edita o PADRÃO da rede; com uma franquia
// selecionada, edita a política da franquia (que herda o padrão seção a seção).
const ProgressaoMotoristas: React.FC = () => {
  const navigate = useNavigate();
  const rede = useRedeVisao();
  const { toast } = useToast();
  const tenantId = rede.tenantId;
  const modoRede = rede.isMaster && !tenantId;
  const [aba, setAba] = useState<Aba>(modoRede ? 'regras' : 'visao');
  const [politica, setPolitica] = useState<RespostaPolitica | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [versao, setVersao] = useState(0);

  const { loading } = useCarregamento(async (ativo) => {
    try {
      const r = await (modoRede ? progressaoService.politicaPadrao() : progressaoService.politica(tenantId));
      if (!ativo()) return;
      setPolitica(r);
      setErro(null);
    } catch (e) {
      if (!ativo()) return;
      setPolitica(null);
      setErro(msgErroApi(e, 'Não foi possível carregar a política de progressão.'));
    }
  }, [tenantId, modoRede]);
  const salvar = useCallback(async (secoes: Partial<Record<SecaoPolitica, unknown>>): Promise<boolean> => {
    setSalvando(true);
    try {
      const r = modoRede ? await progressaoService.salvarPoliticaPadrao(secoes) : await progressaoService.salvarPolitica(tenantId, secoes);
      setPolitica(r);
      setVersao((v) => v + 1);
      const restaurou = Object.values(secoes).some((v) => v === null);
      toast({
        variant: 'success',
        title: restaurou ? 'Padrão da Matriz restaurado' : 'Configuração salva',
        description: modoRede ? 'Vale para todas as franquias que não personalizaram esta parte.' : 'Os motoristas são reavaliados em até 5 minutos.',
      });
      return true;
    } catch (e) {
      toast({ variant: 'destructive', title: 'Não foi possível salvar', description: msgErroApi(e, 'Verifique os campos.') });
      return false;
    } finally {
      setSalvando(false);
    }
  }, [modoRede, tenantId, toast]);

  const ativo = politica ? (politica.escopo === 'MATRIZ' ? politica.padrao.ativo : politica.efetiva.ativo) : false;

  return (
    <div className="space-y-6 p-6 text-white">
      <div className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
        <div className="max-w-3xl space-y-1">
          <button type="button" onClick={() => navigate('/categorias')} className="mb-2 inline-flex items-center gap-1.5 text-sm text-neutral-400 hover:text-white">
            <ArrowLeft size={15} /> Categorias
          </button>
          <h1 className="text-2xl font-bold">Progressão de motoristas</h1>
          <p className="text-sm text-neutral-400">
            {modoRede
              ? 'Padrão da rede: regras, perfis e níveis que toda franquia herda. Cada franquia pode personalizar a própria operação.'
              : `Todo motorista começa na categoria de entrada e sobe para categorias melhores conforme o desempenho${rede.franquiaSelecionadaNome ? ` — ${rede.franquiaSelecionadaNome}` : ''}.`}
          </p>
        </div>
      </div>

      <RedeVisaoBar />

      {erro && <Cartao><p className="text-sm text-red-300">{erro}</p></Cartao>}

      {politica && (
        <Cartao
          titulo={modoRede ? 'Progressão ligada por padrão' : 'Progressão nesta franquia'}
          descricao={ativo
            ? 'Ligada: o despacho oferece a cada motorista só as categorias liberadas para ele, e o motor promove, avisa e rebaixa automaticamente.'
            : 'Desligada: o despacho usa a categoria do veículo, como antes. Configure as categorias antes de ligar.'}
          acoes={<>
            <SeloHeranca escopo={politica.escopo} personalizada={personalizada(politica, 'ativo')} salvando={salvando} onRestaurar={() => void salvar({ ativo: null })} />
            <div className="flex items-center gap-3 rounded-lg border border-neutral-800 bg-neutral-900 px-3 py-2">
              <span className="text-sm font-semibold">{ativo ? 'Ligada' : 'Desligada'}</span>
              <Switch checked={ativo} disabled={salvando} onCheckedChange={(v) => void salvar({ ativo: v })} />
            </div>
          </>}
        >
          <span />
        </Cartao>
      )}

      <div className="flex flex-wrap gap-2 border-b border-neutral-800 pb-px">
        {ABAS.map((a) => (
          <button
            key={a.id}
            type="button"
            onClick={() => setAba(a.id)}
            className={`-mb-px inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-semibold transition ${aba === a.id ? 'border-[#0055FF] text-white' : 'border-transparent text-neutral-400 hover:text-white'}`}
          >
            {a.icone}{a.rotulo}
          </button>
        ))}
      </div>

      {modoRede && ABAS.find((a) => a.id === aba)?.precisaFranquia ? (
        <AvisoFranquiaObrigatoria>
          Você está com Toda a Rede selecionado. Escolha uma franquia na barra acima para ver os motoristas e configurar os requisitos das categorias dela.
        </AvisoFranquiaObrigatoria>
      ) : loading || !politica ? (
        !erro && <Cartao><p className="text-sm text-neutral-500">Carregando...</p></Cartao>
      ) : aba === 'visao' ? (
        <VisaoGeral tenantId={tenantId} versao={versao} />
      ) : aba === 'categorias' ? (
        <RequisitosCategorias tenantId={tenantId} politica={politica.efetiva} />
      ) : aba === 'regras' ? (
        <RegrasPerfis key={`regras-${versao}-${tenantId ?? 'rede'}`} politica={politica} salvar={salvar} salvando={salvando} />
      ) : (
        <NiveisBeneficios key={`niveis-${versao}-${tenantId ?? 'rede'}`} politica={politica} salvar={salvar} salvando={salvando} />
      )}
    </div>
  );
};

export default ProgressaoMotoristas;
