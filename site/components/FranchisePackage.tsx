import React from 'react';
import { motion } from 'framer-motion';
import { Check } from 'lucide-react';
import SectionHeader from './SectionHeader';
import { useSecao, visivel } from '../content/conteudo';
import { Icone } from '../content/icones';

// Cor de cada card, pela posição (o conteúdo vem do Painel).
const GRADIENTES = ['from-tec-primary to-cyan-300', 'from-violet-500 to-fuchsia-400', 'from-emerald-500 to-teal-300', 'from-rose-500 to-orange-300', 'from-blue-500 to-sky-300', 'from-tec-gold to-amber-300'];

const FranchisePackage: React.FC = () => {
  const c = useSecao('franquias.incluso');
  if (!visivel(c)) return null;
  const items = (c.itens as { icone: string; titulo: string; descricao: string }[])
    .map((i, idx) => ({ icone: i.icone, title: i.titulo, desc: i.descricao, gradient: GRADIENTES[idx % GRADIENTES.length] }));

  return (
    <section className="py-24 bg-tec-dark relative overflow-hidden">
      <div className="absolute inset-0 opacity-[0.06] bg-[linear-gradient(to_right,#fff_1px,transparent_1px),linear-gradient(to_bottom,#fff_1px,transparent_1px)] bg-[size:64px_64px] [mask-image:radial-gradient(ellipse_at_center,black_30%,transparent_75%)]" />

      <div className="container mx-auto px-6 relative">
        <SectionHeader title={c.titulo} highlight={c.destaque} subtitle={c.subtitulo} />

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 max-w-5xl mx-auto">
          {items.map((item, idx) => (
            <motion.div
              key={idx}
              initial={{ opacity: 0, scale: 0.95 }}
              whileInView={{ opacity: 1, scale: 1 }}
              viewport={{ once: true }}
              transition={{ duration: 0.4, delay: idx * 0.07 }}
              className="group relative flex items-start gap-4 p-5 rounded-2xl border border-white/10 bg-white/[0.03] backdrop-blur-xl hover:bg-white/[0.06] hover:border-white/20 hover:-translate-y-0.5 transition-all duration-300 overflow-hidden"
            >
              <div className={`absolute -bottom-12 -right-12 w-32 h-32 rounded-full blur-3xl bg-gradient-to-br ${item.gradient} opacity-0 group-hover:opacity-20 transition-opacity duration-500`} />
              <div className={`relative w-11 h-11 shrink-0 rounded-xl bg-gradient-to-br ${item.gradient} flex items-center justify-center text-white shadow-lg group-hover:scale-110 transition-transform duration-300`}>
                <Icone nome={item.icone} size={20} />
              </div>
              <div className="relative flex-1">
                <h4 className="text-base font-semibold text-white mb-1 flex items-center gap-2">
                  {item.title}
                  <Check className="w-4 h-4 text-emerald-400 opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all duration-300" />
                </h4>
                <p className="text-gray-400 text-sm leading-relaxed">{item.desc}</p>
              </div>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
};

export default FranchisePackage;
