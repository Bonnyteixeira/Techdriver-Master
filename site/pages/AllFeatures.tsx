import React, { useState } from 'react';
import { Smartphone, Navigation, LayoutDashboard, CheckCircle2 } from 'lucide-react';
import Button from '../components/Button';
import Contact from '../components/Contact';
import { useSecao, visivel } from '../content/conteudo';
import { Icone } from '../content/icones';

type Aba = 'passageiro' | 'motorista' | 'gestor';
type Card = { icone: string; titulo: string; descricao: string };

// Na tabela comparativa: "sim" vira ✓ e "não" vira ✗; outro texto aparece como está.
const ehSim = (v: string) => v.trim().toLowerCase() === 'sim';
const ehNao = (v: string) => ['não', 'nao'].includes(v.trim().toLowerCase());

const AllFeatures: React.FC = () => {
  const [activeTab, setActiveTab] = useState<Aba>('passageiro');
  const hero = useSecao('funcionalidades.hero');
  const abas = useSecao('funcionalidades.abas');
  const comparativo = useSecao('funcionalidades.comparativo');
  const chamada = useSecao('funcionalidades.chamada');
  const features = abas[activeTab] as Card[];

  const botoes: { id: Aba; rotulo: string; icone: React.ElementType; ativo: string }[] = [
    { id: 'passageiro', rotulo: abas.abaPassageiro, icone: Smartphone, ativo: 'bg-blue-600 text-white shadow-lg shadow-blue-600/30' },
    { id: 'motorista', rotulo: abas.abaMotorista, icone: Navigation, ativo: 'bg-yellow-600 text-white shadow-lg shadow-yellow-600/30' },
    { id: 'gestor', rotulo: abas.abaGestor, icone: LayoutDashboard, ativo: 'bg-green-600 text-white shadow-lg shadow-green-600/30' },
  ];

  return (
    <div className="pt-20 min-h-screen bg-tec-dark">
      {/* Hero */}
      <section className="bg-zinc-900 border-b border-zinc-800 py-20">
        <div className="container mx-auto px-6 text-center">
          <h1 className="text-4xl md:text-6xl font-display font-bold text-white mb-6">
            {hero.titulo} <span className="text-blue-500">{hero.destaque}</span>.
          </h1>
          <p className="text-xl text-gray-400 max-w-3xl mx-auto">
            {hero.texto}
          </p>
        </div>
      </section>

      {/* Tabs Navigation */}
      <section className="sticky top-20 z-40 bg-tec-dark/95 backdrop-blur border-b border-zinc-800 py-4">
        <div className="container mx-auto px-6 flex justify-center gap-4 flex-wrap">
          {botoes.map((b) => (
            <button
              key={b.id}
              onClick={() => setActiveTab(b.id)}
              className={`px-6 py-3 rounded-full font-bold transition-all duration-300 flex items-center gap-2 ${activeTab === b.id ? b.ativo : 'bg-zinc-800 text-gray-400 hover:bg-zinc-700'}`}
            >
              <b.icone size={18} /> {b.rotulo}
            </button>
          ))}
        </div>
      </section>

      {/* Features Grid */}
      <section className="py-24">
        <div className="container mx-auto px-6">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 animate-in fade-in slide-in-from-bottom-4 duration-700">
            {features.map((item, idx) => (
              <div
                key={idx}
                className={`bg-zinc-900/50 border border-zinc-800 p-6 rounded-2xl group hover:-translate-y-1 transition-all duration-300 hover:shadow-[0_0_30px_rgba(255,255,255,0.05)] ${
                  activeTab === 'passageiro' ? 'hover:border-blue-500' :
                  activeTab === 'motorista' ? 'hover:border-yellow-500' : 'hover:border-green-500'
                }`}
              >
                <div className={`w-12 h-12 rounded-xl flex items-center justify-center mb-4 transition-colors ${
                  activeTab === 'passageiro' ? 'bg-blue-500/10 text-blue-500 group-hover:bg-blue-500 group-hover:text-white' :
                  activeTab === 'motorista' ? 'bg-yellow-500/10 text-yellow-500 group-hover:bg-yellow-500 group-hover:text-white' :
                  'bg-green-500/10 text-green-500 group-hover:bg-green-500 group-hover:text-white'
                }`}>
                  <Icone nome={item.icone} size={24} />
                </div>
                <h3 className="text-lg font-bold text-white mb-2">{item.titulo}</h3>
                <p className="text-gray-400 text-sm leading-relaxed">{item.descricao}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Comparison Table */}
      {visivel(comparativo) && (
        <section className="py-24 bg-zinc-950 border-t border-zinc-900">
          <div className="container mx-auto px-6">
            <div className="text-center mb-16">
              <h2 className="text-3xl font-bold text-white mb-4">{comparativo.titulo}</h2>
              <p className="text-gray-400">{comparativo.subtitulo}</p>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr>
                    <th className="p-4 text-gray-500 font-medium border-b border-zinc-800">{comparativo.colunaRecurso}</th>
                    <th className="p-4 text-white font-bold border-b border-zinc-800 bg-zinc-900/50 rounded-t-xl text-center min-w-[180px]">
                      <span className="text-tec-primary">{comparativo.colunaNos}</span>
                    </th>
                    <th className="p-4 text-gray-500 font-medium border-b border-zinc-800 text-center min-w-[180px]">{comparativo.colunaOutros}</th>
                    <th className="p-4 text-gray-500 font-medium border-b border-zinc-800 text-center min-w-[180px]">{comparativo.colunaProprio}</th>
                  </tr>
                </thead>
                <tbody>
                  {(comparativo.linhas as { recurso: string; nos: string; outros: string; proprio: string }[]).map((row, idx) => (
                    <tr key={idx} className="border-b border-zinc-800 hover:bg-zinc-900/30 transition-colors">
                      <td className="p-4 text-white font-medium">{row.recurso}</td>
                      <td className="p-4 text-center bg-zinc-900/30 border-x border-zinc-800/50">
                        {ehSim(row.nos) ? <CheckCircle2 className="w-6 h-6 text-green-500 mx-auto" /> : ehNao(row.nos) ? '❌' : <span className="text-green-500 font-bold">{row.nos}</span>}
                      </td>
                      <td className="p-4 text-center text-gray-500">
                        {ehSim(row.outros) ? <CheckCircle2 className="w-6 h-6 text-gray-600 mx-auto" /> : ehNao(row.outros) ? '❌' : row.outros}
                      </td>
                      <td className="p-4 text-center text-gray-500">
                        {ehSim(row.proprio) ? <CheckCircle2 className="w-6 h-6 text-gray-600 mx-auto" /> : ehNao(row.proprio) ? '❌' : row.proprio}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}

      {/* CTA */}
      {visivel(chamada) && (
        <section className="py-20 bg-gradient-to-r from-tec-primary to-blue-600 text-center">
          <div className="container mx-auto px-6">
            <h2 className="text-3xl md:text-5xl font-display font-bold text-white mb-6">
              {chamada.titulo}
            </h2>
            <p className="text-xl text-white/90 mb-10 max-w-2xl mx-auto">
              {chamada.texto}
            </p>
            <Button
              variant="white"
              size="lg"
              className="shadow-2xl"
              onClick={() => document.getElementById('contact')?.scrollIntoView({ behavior: 'smooth' })}
            >
              {chamada.botao}
            </Button>
          </div>
        </section>
      )}

      <div id="contact">
        <Contact />
      </div>
    </div>
  );
};

export default AllFeatures;
