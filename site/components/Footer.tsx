import React from 'react';
import { Facebook, Instagram, Linkedin, Youtube, Music2, Mail, Phone, MapPin, MessageCircle, ArrowUp, ChevronRight, Sparkles } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import Logo from './Logo';
import { RedeSocial, linkInterno, telHref, useRedesSociais, useSecao } from '../content/conteudo';

// Visual de cada rede; QUAIS aparecem vem do Painel (Site Institucional ›
// Redes Sociais — mesma configuração da tela Sobre do app).
const REDES: Record<RedeSocial, { icon: React.ElementType; label: string; hover: string }> = {
  INSTAGRAM: { icon: Instagram, label: 'Instagram', hover: 'hover:from-pink-500 hover:to-orange-400' },
  LINKEDIN: { icon: Linkedin, label: 'LinkedIn', hover: 'hover:from-blue-600 hover:to-sky-400' },
  FACEBOOK: { icon: Facebook, label: 'Facebook', hover: 'hover:from-blue-600 hover:to-indigo-500' },
  YOUTUBE: { icon: Youtube, label: 'YouTube', hover: 'hover:from-red-600 hover:to-rose-400' },
  TIKTOK: { icon: Music2, label: 'TikTok', hover: 'hover:from-zinc-600 hover:to-fuchsia-500' },
};

const linkClass = 'group inline-flex items-center gap-1.5 text-sm text-gray-400 hover:text-white transition-colors';

const FooterLink: React.FC<{ label: string; link: string }> = ({ label, link }) => {
  const content = (
    <>
      <ChevronRight className="w-3.5 h-3.5 -ml-5 opacity-0 text-tec-primary group-hover:ml-0 group-hover:opacity-100 transition-all duration-300" />
      {label}
    </>
  );
  return linkInterno(link)
    ? <Link to={link} className={linkClass}>{content}</Link>
    : <a href={link} target={link.startsWith('http') ? '_blank' : undefined} rel="noopener noreferrer" className={linkClass}>{content}</a>;
};

const Watermark: React.FC = () => (
  <div aria-hidden className="pointer-events-none select-none text-center font-display font-bold leading-none tracking-tighter text-[18vw] md:text-[14vw] footer-watermark -mb-[3vw]">
    TECHDRIVER
  </div>
);

const Signature: React.FC<{ nome: string }> = ({ nome }) => nome ? (
  <p className="group inline-flex items-center gap-1.5 text-gray-500 text-sm cursor-default">
    Desenvolvido por
    <Sparkles className="w-3.5 h-3.5 text-tec-primary signature-sparkle" />
    <span className="signature-name relative font-display font-semibold">
      {nome}
      <span className="absolute left-0 -bottom-0.5 h-px w-0 group-hover:w-full bg-gradient-to-r from-tec-primary to-violet-400 transition-all duration-500" />
    </span>
  </p>
) : null;

const Footer: React.FC = () => {
  const { pathname } = useLocation();
  const rodape = useSecao('global.rodape');
  const contato = useSecao('global.contato');
  const redes = useRedesSociais();

  const socials = redes.filter((r) => REDES[r.rede]).map((r) => ({ ...REDES[r.rede], href: r.url }));
  // Link sem destino não aparece; coluna sem nenhum link também não.
  const columns = (rodape.colunas as { titulo: string; links: { rotulo: string; link: string }[] }[])
    .map((c) => ({ title: c.titulo, links: c.links.filter((l) => l.link) }))
    .filter((c) => c.links.length);
  const contacts = [
    { icon: Mail, text: contato.email, href: `mailto:${contato.email}`, gradient: 'from-tec-primary to-cyan-300' },
    { icon: Phone, text: contato.telefone, href: telHref(contato.telefone), gradient: 'from-violet-500 to-fuchsia-400' },
    ...(contato.whatsapp
      ? [{ icon: MessageCircle, text: `WhatsApp ${contato.whatsapp}`, href: `https://wa.me/${telHref(contato.whatsapp).replace('tel:+', '')}`, gradient: 'from-emerald-500 to-green-300' }]
      : []),
    { icon: MapPin, text: contato.endereco, gradient: 'from-emerald-500 to-teal-300' },
  ].filter((c) => c.text) as { icon: React.ElementType; text: string; href?: string; gradient: string }[];

  // Nas páginas internas, o rodapé mostra só a marca d'água
  if (pathname !== '/') {
    return (
      <footer className="relative bg-black overflow-hidden pt-12">
        <div className="absolute top-0 inset-x-0 h-px bg-gradient-to-r from-transparent via-tec-primary to-transparent" />
        <div className="text-center mb-4"><Signature nome={rodape.assinatura} /></div>
        <Watermark />
      </footer>
    );
  }

  return (
    <footer className="relative bg-black overflow-hidden">
      {/* Linha de luz no topo */}
      <div className="absolute top-0 inset-x-0 h-px bg-gradient-to-r from-transparent via-tec-primary to-transparent" />
      {/* Brilhos de fundo */}
      <div className="absolute -top-40 left-1/4 w-96 h-96 bg-tec-primary/10 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute -bottom-40 right-1/4 w-96 h-96 bg-violet-600/10 rounded-full blur-3xl pointer-events-none" />

      <div className="container mx-auto px-6 relative pt-20">

        {/* Colunas */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-12 max-w-6xl mx-auto mb-16">

          {/* Marca */}
          <div className="lg:col-span-4">
            <div className="mb-6">
              <Logo />
            </div>
            <p className="text-gray-400 text-sm leading-relaxed mb-6 max-w-xs">
              {rodape.textoMarca}
            </p>
            <div className="flex gap-3">
              {socials.map((s) => (
                <a
                  key={s.label}
                  href={s.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={s.label}
                  className={`w-10 h-10 rounded-xl border border-white/10 bg-gradient-to-br from-white/[0.04] to-white/[0.04] ${s.hover} hover:border-transparent flex items-center justify-center text-gray-400 hover:text-white hover:-translate-y-1 hover:shadow-lg transition-all duration-300`}
                >
                  <s.icon size={18} />
                </a>
              ))}
            </div>
          </div>

          {/* Links */}
          {columns.map((col) => (
            <div key={col.title} className="lg:col-span-2">
              <h4 className="text-white font-semibold mb-5 flex items-center gap-2">
                <span className="w-1.5 h-4 rounded-full bg-gradient-to-b from-tec-primary to-violet-500" />
                {col.title}
              </h4>
              <ul className="space-y-3">
                {col.links.map((l) => (
                  <li key={l.rotulo}><FooterLink label={l.rotulo} link={l.link} /></li>
                ))}
              </ul>
            </div>
          ))}

          {/* Contato */}
          <div className="lg:col-span-4">
            <h4 className="text-white font-semibold mb-5 flex items-center gap-2">
              <span className="w-1.5 h-4 rounded-full bg-gradient-to-b from-tec-primary to-violet-500" />
              Contato
            </h4>
            <ul className="space-y-3">
              {contacts.map((c) => {
                const inner = (
                  <>
                    <span className={`w-9 h-9 shrink-0 rounded-lg bg-gradient-to-br ${c.gradient} flex items-center justify-center text-white shadow-lg group-hover:scale-110 transition-transform duration-300`}>
                      <c.icon size={16} />
                    </span>
                    <span className="text-sm text-gray-300 group-hover:text-white transition-colors break-all">{c.text}</span>
                  </>
                );
                const cls = 'group flex items-center gap-3 p-2 -m-2 rounded-xl hover:bg-white/[0.04] transition-colors';
                return (
                  <li key={c.text}>
                    {c.href ? <a href={c.href} className={cls}>{inner}</a> : <div className={cls}>{inner}</div>}
                  </li>
                );
              })}
            </ul>
          </div>
        </div>

        {/* Barra inferior */}
        <div className="relative max-w-6xl mx-auto border-t border-white/10 py-8 flex flex-col items-center gap-4">
          {/* Direitos + assinatura empilhados no centro */}
          <div className="flex flex-col items-center gap-1.5 text-center">
            <p className="text-gray-500 text-sm">
              © {new Date().getFullYear()} {rodape.direitos}
            </p>
            <Signature nome={rodape.assinatura} />
          </div>
          <button
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            className="group inline-flex items-center gap-2 text-sm text-gray-400 hover:text-white transition-colors md:absolute md:right-0 md:top-1/2 md:-translate-y-1/2"
          >
            Voltar ao topo
            <span className="w-8 h-8 rounded-lg border border-white/10 group-hover:border-tec-primary group-hover:bg-tec-primary/10 flex items-center justify-center transition-all">
              <ArrowUp className="w-4 h-4 group-hover:-translate-y-0.5 transition-transform" />
            </span>
          </button>
        </div>
      </div>

      <div className="-mt-4">
        <Watermark />
      </div>
    </footer>
  );
};

export default Footer;
