import React from 'react';
import Button from '../components/Button';
import Contact from '../components/Contact';
import { BarChart3 } from 'lucide-react';
import { useSecao, visivel } from '../content/conteudo';
import { useIrPara } from '../content/links';
import { Icone } from '../content/icones';

// Visual de cada pilar, pela posição (o do meio fica elevado); o conteúdo vem do Painel.
const PILARES = [
  { borda: 'hover:border-tec-primary hover:shadow-[0_0_30px_rgba(30,167,225,0.2)]', icone: 'from-blue-600 to-blue-800', ponto: 'bg-blue-500', extra: '' },
  { borda: 'hover:border-tec-gold hover:shadow-[0_0_30px_rgba(212,175,55,0.2)]', icone: 'from-yellow-500 to-yellow-700', ponto: 'bg-yellow-500', extra: 'relative transform md:-translate-y-6 z-10' },
  { borda: 'hover:border-green-500 hover:shadow-[0_0_30px_rgba(34,197,94,0.2)]', icone: 'from-green-600 to-green-800', ponto: 'bg-green-500', extra: '' },
];

interface Pilar { icone: string; titulo: string; descricao: string; itens: { texto: string }[] }
interface Bloco { icone: string; titulo: string; texto: string; itens: { texto: string }[]; botao: string; imagem: string }

const System: React.FC = () => {
  const irPara = useIrPara();
  const hero = useSecao('sistema.hero');
  const pilares = useSecao('sistema.pilares');
  const detalhes = useSecao('sistema.detalhes');
  const infra = useSecao('sistema.infraestrutura');

  const scrollToContact = () => {
    document.getElementById('contact')?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div className="pt-20 min-h-screen bg-tec-dark">

      {/* 1. Hero Section System */}
      <section className="relative py-24 overflow-hidden">
        <div className="absolute inset-0 bg-[url('https://grainy-gradients.vercel.app/noise.svg')] opacity-5"></div>
        <div className="absolute top-0 right-0 w-1/2 h-1/2 bg-tec-primary/10 blur-[120px] rounded-full"></div>

        <div className="container mx-auto px-6 relative z-10">
          <div className="flex flex-col lg:flex-row items-center gap-16">
            <div className="lg:w-1/2">
              <h1 className="text-5xl md:text-6xl font-display font-bold text-white leading-tight mb-6">
                {hero.titulo} <span className="text-transparent bg-clip-text bg-gradient-to-r from-tec-primary to-blue-600">{hero.destaque}</span>
              </h1>
              <p className="text-xl text-gray-400 mb-8 leading-relaxed border-l-4 border-tec-primary pl-6">
                {hero.texto}
              </p>
              <div className="flex flex-col sm:flex-row gap-4">
                <Button size="lg" onClick={scrollToContact}>
                  {hero.botaoPrincipal}
                </Button>
                <Button variant="outline" size="lg" onClick={() => irPara(hero.botaoSecundarioLink)}>
                  {hero.botaoSecundario}
                </Button>
              </div>
            </div>

            <div className="lg:w-1/2 relative">
               <div className="relative z-10 rounded-2xl overflow-hidden shadow-2xl border border-zinc-700 bg-zinc-900/50 backdrop-blur-sm group">
                  <img
                    src={hero.imagem}
                    alt="Dashboard TechDriver"
                    className="w-full h-auto opacity-90 group-hover:scale-105 transition-transform duration-700"
                  />
                  {/* Floating Elements */}
                  <div className="absolute bottom-6 left-6 bg-black/80 backdrop-blur border border-zinc-700 p-4 rounded-xl flex items-center gap-4 shadow-xl">
                    <div className="h-10 w-10 bg-green-500/20 rounded-lg flex items-center justify-center text-green-500">
                      <BarChart3 />
                    </div>
                    <div>
                      <p className="text-xs text-gray-400 uppercase font-bold">{hero.indicadorRotulo}</p>
                      <p className="text-white font-mono font-bold">{hero.indicadorValor}</p>
                    </div>
                  </div>
               </div>
               {/* Background Glow */}
               <div className="absolute -inset-4 bg-gradient-to-r from-tec-primary to-blue-600 rounded-2xl blur-2xl opacity-20 -z-10"></div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Three Pillars */}
      {visivel(pilares) && (
        <section className="py-24 bg-zinc-950 border-y border-zinc-900">
          <div className="container mx-auto px-6">
            <div className="text-center mb-16 max-w-3xl mx-auto">
              <h2 className="text-3xl md:text-4xl font-display font-bold text-white mb-4">{pilares.titulo}</h2>
              <p className="text-gray-400">{pilares.subtitulo}</p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
              {(pilares.pilares as Pilar[]).map((p, i) => {
                const e = PILARES[i % PILARES.length];
                return (
                  <div key={i} className={`bg-zinc-900 border border-zinc-800 p-8 rounded-2xl transition-all duration-300 group ${e.borda} ${e.extra}`}>
                    <div className={`w-16 h-16 bg-gradient-to-br ${e.icone} rounded-2xl flex items-center justify-center mb-6 shadow-lg`}>
                      <Icone nome={p.icone} className="text-white w-8 h-8" />
                    </div>
                    <h3 className="text-2xl font-bold text-white mb-3">{p.titulo}</h3>
                    <p className="text-gray-400 mb-6">{p.descricao}</p>
                    <ul className="space-y-2 text-sm text-gray-300">
                      {p.itens.map((item, j) => (
                        <li key={j} className="flex items-center gap-2"><div className={`w-1.5 h-1.5 ${e.ponto} rounded-full`}></div> {item.texto}</li>
                      ))}
                    </ul>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* 3. Deep Dive Features (blocos alternando o lado da imagem) */}
      {visivel(detalhes) && (
        <section className="py-24 bg-tec-dark">
          <div className="container mx-auto px-6">
            {(detalhes.blocos as Bloco[]).map((b, i) => {
              const imagemAEsquerda = i % 2 === 0;
              const ultimo = i === (detalhes.blocos as Bloco[]).length - 1;
              return (
                <div key={i} className={`flex flex-col md:flex-row items-center gap-12 ${ultimo ? '' : 'mb-24'}`}>
                  <div className={`md:w-1/2 ${imagemAEsquerda ? 'order-2 md:order-1' : 'md:order-2'}`}>
                    <img
                      src={b.imagem}
                      alt={b.titulo}
                      className="rounded-2xl border border-zinc-800 shadow-2xl grayscale hover:grayscale-0 transition-all duration-500"
                    />
                  </div>
                  <div className={`md:w-1/2 ${imagemAEsquerda ? 'order-1 md:order-2' : 'md:order-1'}`}>
                    <div className="bg-zinc-800/50 p-3 rounded-xl inline-block mb-4 text-tec-primary">
                      <Icone nome={b.icone} size={24} />
                    </div>
                    <h3 className="text-3xl font-bold text-white mb-4">{b.titulo}</h3>
                    <p className="text-gray-400 text-lg leading-relaxed mb-6">{b.texto}</p>
                    {b.itens.length > 0 && (
                      <ul className="grid grid-cols-2 gap-4">
                        {b.itens.map((item, j) => (
                          <li key={j} className="flex items-center gap-2 text-gray-300 font-medium"><div className="h-1 w-4 bg-tec-primary"></div> {item.texto}</li>
                        ))}
                      </ul>
                    )}
                    {b.botao && (
                      <Button variant="outline" className={b.itens.length ? 'mt-6' : ''} onClick={scrollToContact}>
                        {b.botao}
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* 4. Tech Specs */}
      {visivel(infra) && (
        <section className="py-24 bg-gradient-to-b from-zinc-900 to-black">
          <div className="container mx-auto px-6">
             <h2 className="text-3xl font-bold text-white text-center mb-12">{infra.titulo}</h2>
             <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                {(infra.itens as { valor: string; rotulo: string }[]).map((it, i) => (
                  <div key={i} className="bg-zinc-900/50 border border-zinc-800 p-4 sm:p-6 rounded-xl text-center">
                     <div className="text-tec-primary font-mono text-xl sm:text-2xl lg:text-3xl font-bold mb-2">{it.valor}</div>
                     <p className="text-gray-500 text-sm">{it.rotulo}</p>
                  </div>
                ))}
             </div>
          </div>
        </section>
      )}

      <div id="contact">
        <Contact />
      </div>
    </div>
  );
};

export default System;
