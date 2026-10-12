import React from 'react';
import { motion } from 'framer-motion';
import SectionHeader from './SectionHeader';
import { useSecao, visivel } from '../content/conteudo';
import { Icone } from '../content/icones';

// Uma coluna por etapa no desktop (o número de etapas é definido no Painel).
const COLUNAS: Record<number, string> = {
  1: 'md:grid-cols-1', 2: 'md:grid-cols-2', 3: 'md:grid-cols-3', 4: 'md:grid-cols-4', 5: 'md:grid-cols-5', 6: 'md:grid-cols-6',
};

const FranchiseTimeline: React.FC = () => {
  const c = useSecao('franquias.jornada');
  if (!visivel(c)) return null;
  const steps = (c.etapas as { icone: string; titulo: string; descricao: string }[])
    .map((e, i) => ({ num: String(i + 1).padStart(2, '0'), icone: e.icone, title: e.titulo, desc: e.descricao }));
  const margemDaLinha = { left: `${50 / Math.max(steps.length, 1)}%`, right: `${50 / Math.max(steps.length, 1)}%` };

  return (
    <section className="py-24 bg-gradient-to-b from-zinc-950 to-black relative overflow-hidden">
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[300px] bg-tec-primary/10 rounded-full blur-3xl pointer-events-none" />

      <div className="container mx-auto px-6 relative">
        <SectionHeader title={c.titulo} highlight={c.destaque} />

        <div className={`relative grid grid-cols-1 ${COLUNAS[steps.length] ?? 'md:grid-cols-4'} gap-6 max-w-6xl mx-auto`}>
          {/* Linha de progresso (do centro da 1ª etapa ao centro da última) que se desenha ao entrar na tela */}
          <div className="hidden md:block absolute top-8 h-px bg-white/10" style={margemDaLinha} />
          <motion.div
            initial={{ scaleX: 0 }}
            whileInView={{ scaleX: 1 }}
            viewport={{ once: true }}
            transition={{ duration: 1.6, ease: 'easeInOut', delay: 0.3 }}
            style={margemDaLinha}
            className="hidden md:block absolute top-8 h-px origin-left bg-gradient-to-r from-tec-primary via-violet-500 to-tec-gold shadow-[0_0_12px_rgba(30,167,225,0.8)]"
          />

          {steps.map((step, idx) => (
            <motion.div
              key={step.num}
              initial={{ opacity: 0, y: 30 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.5, delay: 0.3 + idx * 0.35 }}
              className="group relative flex flex-col items-center text-center"
            >
              {/* Marcador com ícone */}
              <div className="relative z-10 mb-6">
                <div className="absolute inset-0 rounded-full bg-gradient-to-br from-tec-primary to-violet-500 blur-lg opacity-50 group-hover:opacity-90 transition-opacity" />
                <div className="relative w-16 h-16 rounded-full p-[2px] bg-gradient-to-br from-tec-primary via-violet-500 to-tec-gold">
                  <div className="w-full h-full rounded-full bg-zinc-950 flex items-center justify-center text-white group-hover:bg-transparent transition-colors duration-300">
                    <Icone nome={step.icone} size={24} />
                  </div>
                </div>
              </div>

              {/* Card */}
              <div className="relative w-full h-full p-5 rounded-2xl border border-white/10 bg-white/[0.03] backdrop-blur-xl group-hover:border-white/20 group-hover:bg-white/[0.06] group-hover:-translate-y-1 transition-all duration-300">
                <span className="block font-mono text-xs tracking-widest text-transparent bg-clip-text bg-gradient-to-r from-tec-primary to-tec-gold mb-2">
                  ETAPA {step.num}
                </span>
                <h3 className="text-base font-semibold text-white mb-2">{step.title}</h3>
                <p className="text-gray-400 text-sm leading-relaxed">{step.desc}</p>
              </div>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
};

export default FranchiseTimeline;
