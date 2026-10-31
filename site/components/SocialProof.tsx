import React, { useEffect, useRef, useState } from 'react';
import { Star, Quote } from 'lucide-react';
import { animate, motion, useInView } from 'framer-motion';
import SectionHeader from './SectionHeader';
import { useSecao, visivel } from '../content/conteudo';
import { Icone } from '../content/icones';

// Cores alternadas dos cards e dos números, pela posição (conteúdo vem do Painel).
const ACENTOS = ['blue', 'cyan'] as const;
const ESTILOS_NUMEROS = [
  { gradient: 'from-tec-primary to-cyan-300', glow: 'bg-tec-primary/20' },
  { gradient: 'from-violet-500 to-fuchsia-400', glow: 'bg-violet-500/20' },
  { gradient: 'from-emerald-500 to-teal-300', glow: 'bg-emerald-500/20' },
  { gradient: 'from-amber-500 to-orange-400', glow: 'bg-amber-500/20' },
];

const accentStyles = {
  blue: {
    border: 'from-blue-500 via-indigo-500 to-violet-500',
    badge: 'bg-blue-500/10 text-blue-300 border-blue-500/30',
    quote: 'text-blue-500/20',
    ring: 'from-blue-500 to-violet-500',
    glow: 'bg-blue-600/25',
    shadow: 'hover:shadow-[0_20px_50px_-15px_rgba(99,102,241,0.55)]',
  },
  cyan: {
    border: 'from-tec-primary via-cyan-400 to-emerald-400',
    badge: 'bg-tec-primary/10 text-cyan-300 border-tec-primary/30',
    quote: 'text-tec-primary/20',
    ring: 'from-tec-primary to-emerald-400',
    glow: 'bg-tec-primary/25',
    shadow: 'hover:shadow-[0_20px_50px_-15px_rgba(30,167,225,0.55)]',
  },
};


// Número que conta de 0 até o valor quando entra na tela
const CountUp: React.FC<{ value: number; decimals: number; prefix: string; suffix: string }> = ({ value, decimals, prefix, suffix }) => {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, margin: '-50px' });
  const [display, setDisplay] = useState(0);

  useEffect(() => {
    if (!inView) return;
    const controls = animate(0, value, { duration: 1.8, ease: 'easeOut', onUpdate: setDisplay });
    return () => controls.stop();
  }, [inView, value]);

  return (
    <span ref={ref}>
      {prefix}{display.toFixed(decimals).replace('.', ',')}{suffix}
    </span>
  );
};

interface Numero { icone: string; valor: number; casasDecimais: number; prefixo: string; sufixo: string; rotulo: string }
interface Depoimento { nome: string; cargo: string; texto: string; foto: string; etiqueta: string }

const SocialProof: React.FC = () => {
  const c = useSecao('inicio.depoimentos');
  if (!visivel(c)) return null;
  const stats = (c.numeros as Numero[]).map((n, i) => ({
    value: n.valor, decimals: Math.max(0, Math.min(3, Math.round(n.casasDecimais))), prefix: n.prefixo, suffix: n.sufixo,
    label: n.rotulo, icone: n.icone, ...ESTILOS_NUMEROS[i % ESTILOS_NUMEROS.length],
  }));
  const testimonials = (c.depoimentos as Depoimento[]).map((d, i) => ({
    id: i, name: d.nome, role: d.cargo, content: d.texto, image: d.foto, badge: d.etiqueta, accent: ACENTOS[i % ACENTOS.length],
  }));

  return (
    <section className="py-24 bg-gradient-to-b from-black to-zinc-900 relative overflow-hidden">
      {/* Brilhos de fundo */}
      <div className="absolute top-20 left-1/4 w-80 h-80 bg-tec-primary/10 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-10 right-1/4 w-80 h-80 bg-violet-600/10 rounded-full blur-3xl pointer-events-none" />

      <div className="container mx-auto px-6 relative">

        {/* Stats */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 max-w-5xl mx-auto mb-24">
          {stats.map((s, i) => (
            <motion.div
              key={i}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.5, delay: i * 0.1 }}
              className="group relative p-px rounded-2xl bg-white/[0.06] hover:bg-white/[0.12] transition-colors duration-300"
            >
              <div className="relative h-full rounded-2xl bg-zinc-950/90 backdrop-blur-xl p-5 overflow-hidden text-center">
                <div className={`absolute -top-10 left-1/2 -translate-x-1/2 w-32 h-32 ${s.glow} rounded-full blur-2xl opacity-60 group-hover:opacity-100 transition-opacity duration-500`} />
                <div className={`relative mx-auto mb-3 w-10 h-10 rounded-lg bg-gradient-to-br ${s.gradient} flex items-center justify-center text-white shadow-lg group-hover:scale-110 transition-transform duration-300`}>
                  <Icone nome={s.icone} size={18} />
                </div>
                <h3 className={`relative text-3xl md:text-4xl font-bold font-display text-transparent bg-clip-text bg-gradient-to-r ${s.gradient} mb-1`}>
                  <CountUp value={s.value} decimals={s.decimals} prefix={s.prefix} suffix={s.suffix} />
                </h3>
                <p className="relative text-gray-400 uppercase text-[11px] font-bold tracking-widest">{s.label}</p>
              </div>
            </motion.div>
          ))}
        </div>

        {/* Testimonials */}
        <SectionHeader title={c.titulo} highlight={c.destaque} subtitle={c.subtitulo} />

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 max-w-5xl mx-auto">
          {testimonials.map((t, i) => {
            const a = accentStyles[t.accent];
            return (
              <motion.div
                key={t.id}
                initial={{ opacity: 0, y: 30 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.6, delay: i * 0.15 }}
                className={`group relative p-px rounded-2xl bg-gradient-to-br ${a.border} transition-all duration-300 hover:-translate-y-1 ${a.shadow}`}
              >
                <div className="relative h-full flex flex-col rounded-2xl bg-zinc-950/95 p-7 overflow-hidden">
                  <div className={`absolute -bottom-16 -right-16 w-48 h-48 ${a.glow} rounded-full blur-3xl opacity-50 group-hover:opacity-90 transition-opacity duration-500`} />
                  <Quote className={`absolute top-5 right-5 w-16 h-16 ${a.quote} rotate-180`} />

                  <div className="relative flex items-center gap-3 mb-5">
                    <div className="flex gap-0.5">
                      {[...Array(5)].map((_, idx) => (
                        <Star key={idx} size={15} className="fill-amber-400 text-amber-400" />
                      ))}
                    </div>
                    <span className={`px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider rounded-full border ${a.badge}`}>
                      {t.badge}
                    </span>
                  </div>

                  <p className="relative text-gray-200 text-base md:text-lg leading-relaxed mb-7 flex-1">"{t.content}"</p>

                  <div className="relative flex items-center gap-4 pt-5 border-t border-white/10">
                    <div className={`p-0.5 rounded-full bg-gradient-to-br ${a.ring}`}>
                      <img src={t.image} alt={t.name} className="w-12 h-12 rounded-full object-cover border-2 border-zinc-950" />
                    </div>
                    <div className="text-left">
                      <h4 className="text-white font-bold">{t.name}</h4>
                      <p className="text-sm text-gray-400">{t.role}</p>
                    </div>
                  </div>
                </div>
              </motion.div>
            );
          })}
        </div>
      </div>
    </section>
  );
};

export default SocialProof;
