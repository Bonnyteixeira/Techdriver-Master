import React from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowRight } from 'lucide-react';
import SectionHeader from './SectionHeader';
import Spotlight, { useSpotlight } from './Spotlight';
import { linkInterno, useSecao, visivel } from '../content/conteudo';
import { Icone } from '../content/icones';

// Visual de cada card, pela posição (o conteúdo vem do Painel).
const ESTILOS = [
  {
    box: 'bg-tec-gold/15 text-amber-300',
    spot: 'rgba(212,175,55,0.16)',
    border: 'border-tec-gold/25 hover:border-tec-gold/60',
    glow: 'hover:shadow-[0_24px_50px_-20px_rgba(212,175,55,0.5)]',
    link: 'text-amber-300',
    line: 'via-tec-gold',
  },
  {
    box: 'bg-violet-400/15 text-violet-400',
    spot: 'rgba(167,139,250,0.16)',
    border: 'border-violet-400/25 hover:border-violet-400/60',
    glow: 'hover:shadow-[0_24px_50px_-20px_rgba(167,139,250,0.55)]',
    link: 'text-violet-300',
    line: 'via-violet-400',
  },
  {
    box: 'bg-tec-primary/15 text-sky-400',
    spot: 'rgba(30,167,225,0.16)',
    border: 'border-tec-primary/25 hover:border-tec-primary/60',
    glow: 'hover:shadow-[0_24px_50px_-20px_rgba(30,167,225,0.55)]',
    link: 'text-sky-300',
    line: 'via-tec-primary',
  },
  {
    box: 'bg-emerald-400/15 text-emerald-400',
    spot: 'rgba(52,211,153,0.16)',
    border: 'border-emerald-400/25 hover:border-emerald-400/60',
    glow: 'hover:shadow-[0_24px_50px_-20px_rgba(52,211,153,0.55)]',
    link: 'text-emerald-300',
    line: 'via-emerald-400',
  },
];

const ContactTopics: React.FC = () => {
  const onMove = useSpotlight();
  const c = useSecao('contato.assuntos');
  if (!visivel(c)) return null;
  const topics = (c.assuntos as { icone: string; titulo: string; descricao: string; link: string }[])
    .map((a, i) => ({ icone: a.icone, title: a.titulo, desc: a.descricao, to: a.link, ...ESTILOS[i % ESTILOS.length] }));

  return (
    <section className="py-14 md:py-20 bg-[#0E1015] border-y border-white/[0.06]">
      <div className="container mx-auto px-6">
        <SectionHeader
          title={c.titulo}
          highlight={c.destaque}
          subtitle={c.subtitulo}
          className="!mb-10 md:!mb-12"
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {topics.map((t, i) => {
            const classe = `group isolate relative overflow-hidden h-full flex flex-col gap-4 p-7 rounded-3xl bg-[#111318] border transition-[border-color,box-shadow] duration-300 ${t.border} ${t.glow}`;
            const corpo = (
              <>
                <Spotlight color={t.spot} size={340} />
                <div className={`absolute top-0 inset-x-7 group-hover:inset-x-0 h-0.5 bg-gradient-to-r from-transparent ${t.line} to-transparent transition-all duration-500`} />
                <div className={`w-12 h-12 rounded-[14px] flex items-center justify-center group-hover:scale-110 group-hover:-rotate-6 transition-transform duration-300 ${t.box}`}>
                  <Icone nome={t.icone} size={22} strokeWidth={1.75} />
                </div>
                <h3 className="font-display text-xl font-semibold text-white">{t.title}</h3>
                <p className="text-[15px] leading-relaxed text-gray-400 group-hover:text-gray-300 transition-colors duration-300">{t.desc}</p>
                <span className={`mt-auto pt-2 inline-flex items-center gap-2 text-sm font-semibold ${t.link}`}>
                  {c.rotuloLink}
                  <ArrowRight className="w-4 h-4 group-hover:translate-x-1.5 transition-transform duration-300" />
                </span>
              </>
            );
            return (
              <motion.div
                key={i}
                initial={{ opacity: 0, y: 30 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.5, delay: i * 0.1 }}
                whileHover={{ y: -8 }}
                className="h-full"
              >
                {linkInterno(t.to)
                  ? <Link to={t.to} onMouseMove={onMove} className={classe}>{corpo}</Link>
                  : <a href={t.to} onMouseMove={onMove} className={classe}>{corpo}</a>}
              </motion.div>
            );
          })}
        </div>
      </div>
    </section>
  );
};

export default ContactTopics;
