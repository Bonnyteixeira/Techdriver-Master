import React, { useEffect, useState, useCallback } from "react";
import {
  Home, Info, Package, Zap, MapPin, Star, Car, Building2,
  Mail, Layout, Save, CheckCircle, AlertCircle, Plus, Trash2,
  ChevronUp, ChevronDown, Loader2, Globe,
} from "lucide-react";
import api from "../../../../services/api";

/* ─────────────────────────────────────────────
   TIPOS
───────────────────────────────────────────── */
interface Slide {
  id: number; badge: string; title: string; subtitle: string;
  description: string;
  primaryCta: { text: string; link: string };
  secondaryCta: { text: string; link: string };
}
interface Pillar { icon: string; title: string; description: string }
interface ProductCard {
  icon: string; title: string; subtitle: string; description: string;
  features: string[]; ctaText: string; ctaLink: string; highlighted: boolean;
}
interface Feature { icon: string; title: string; description: string }
interface Stat { value: string; label: string }
interface Testimonial { name: string; role: string; company: string; text: string; rating: number }
interface DriverPlan {
  name: string; price: string; period: string;
  features: string[]; highlighted: boolean; ctaText: string;
}
interface FranchiseBenefit { icon: string; title: string; description: string }
interface FranchisePackageItem { icon: string; title: string; description: string }
interface FranchiseTimelineStep { step: number; title: string; description: string }
interface FooterLink { label: string; href: string }
interface FooterColumn { title: string; links: FooterLink[] }
interface SocialLink { platform: string; url: string }

/* ─────────────────────────────────────────────
   CONTEÚDO PADRÃO
───────────────────────────────────────────── */
const DEFAULTS: Record<string, any> = {
  hero: {
    slides: [
      { id: 1, badge: "🚀 Plataforma SaaS Multi-Tenant", title: "Lance Seu App de Transporte", subtitle: "em Menos de 30 Dias", description: "A tecnologia completa para operar uma plataforma de mobilidade urbana com sua marca.", primaryCta: { text: "Quero minha Franquia", link: "/franquias" }, secondaryCta: { text: "White-Label — Marca Própria", link: "/white-label" } },
      { id: 2, badge: "💼 Modelo White-Label", title: "Sua Marca.", subtitle: "Nossa Tecnologia.", description: "Plataforma completa personalizada com sua identidade visual.", primaryCta: { text: "Ver White-Label", link: "/white-label" }, secondaryCta: { text: "Falar com consultor", link: "/contato" } },
      { id: 3, badge: "🌆 Expansão Nacional", title: "Opere em qualquer cidade", subtitle: "do Brasil", description: "Cidades abertas para parceiros TechDriver em todo o território nacional.", primaryCta: { text: "Ver cidades disponíveis", link: "/franquias" }, secondaryCta: { text: "Saiba mais", link: "/solucoes" } },
    ],
  },
  sobre: {
    badge: "Nossa Missão",
    title: "Liderando a revolução",
    titleHighlight: "da mobilidade urbana",
    description: "Somos uma plataforma SaaS que capacita empreendedores a lançar e operar aplicativos de transporte com tecnologia de ponta.",
    pillars: [
      { icon: "Headset", title: "Suporte 24/7", description: "Equipe dedicada disponível a qualquer hora para garantir a operação contínua da sua plataforma." },
      { icon: "Building2", title: "Tecnologia Multi-tenant", description: "Infraestrutura robusta que permite múltiplos parceiros operando de forma independente e segura." },
      { icon: "TrendingUp", title: "Expansão Garantida", description: "Metodologia comprovada para lançamento e crescimento sustentável em novas cidades." },
    ],
  },
  produtos: {
    cards: [
      { icon: "Briefcase", title: "Franquias TechDriver", subtitle: "Opere com nossa marca consolidada", description: "Modelo completo com suporte total, marca reconhecida e royalties competitivos.", features: ["Apps iOS e Android", "Painel administrativo", "Suporte jurídico", "Marketing incluso", "Treinamento completo"], ctaText: "Quero ser franqueado", ctaLink: "/franquias", highlighted: true },
      { icon: "Smartphone", title: "Plataforma White-Label", subtitle: "Sua marca, nossa tecnologia", description: "Licencie a tecnologia completa e opere com sua própria identidade visual.", features: ["100% personalizável", "Apps com sua marca", "Você fica com 100% do lucro", "Infraestrutura inclusa", "Suporte técnico dedicado"], ctaText: "Ver White-Label", ctaLink: "/white-label", highlighted: false },
    ],
  },
  funcionalidades: {
    items: [
      { icon: "Server", title: "Infraestrutura Escalável", description: "Cloud-native, alta disponibilidade 99.9% uptime com auto-scaling automático." },
      { icon: "Shield", title: "Segurança Avançada", description: "Criptografia ponta a ponta, LGPD compliant e monitoramento 24/7." },
      { icon: "Headset", title: "Suporte Dedicado", description: "Equipe especializada disponível 24h por dia, 7 dias por semana." },
      { icon: "BarChart", title: "Business Intelligence", description: "Dashboards em tempo real com métricas de negócio e relatórios avançados." },
      { icon: "MapPin", title: "Geolocalização Precisa", description: "Google Maps Enterprise com rastreamento em tempo real e otimização de rotas." },
      { icon: "Zap", title: "Lançamento Rápido", description: "Do contrato à operação em menos de 30 dias com metodologia comprovada." },
    ],
  },
  presenca: {
    operando: ["São Paulo/SP", "Rio de Janeiro/RJ", "Belo Horizonte/MG", "Curitiba/PR", "Salvador/BA", "Fortaleza/CE"],
    proximas: ["Manaus/AM", "Recife/PE", "Porto Alegre/RS", "Goiânia/GO", "Belém/PA"],
    altaDemanda: ["Florianópolis/SC", "Maceió/AL", "Natal/RN", "Teresina/PI", "Campo Grande/MS", "João Pessoa/PB"],
  },
  "social-proof": {
    stats: [
      { value: "10k+", label: "Motoristas Parceiros" },
      { value: "1.5M", label: "Corridas Realizadas" },
      { value: "12", label: "Estados Atendidos" },
      { value: "98%", label: "Satisfação dos Clientes" },
    ],
    testimonials: [
      { name: "Carlos Mendes", role: "Franqueado", company: "TechDriver Campinas", text: "Lançamos em 25 dias e já no terceiro mês estávamos lucrativos. O suporte é incrível.", rating: 5 },
      { name: "Ana Lima", role: "CEO", company: "MoveX — White Label", text: "A plataforma é robusta e o time de TI resolve qualquer problema em minutos.", rating: 5 },
    ],
  },
  "planos-motoristas": {
    plans: [
      { name: "Plano Básico", price: "R$ 0", period: "/corrida", features: ["Sem mensalidade fixa", "Comissão por corrida", "Suporte básico", "App padrão"], highlighted: false, ctaText: "Começar grátis" },
      { name: "Plano Mensal", price: "R$ 89", period: "/mês", features: ["Mensalidade fixa", "0% de comissão", "Suporte prioritário", "Relatórios detalhados"], highlighted: true, ctaText: "Assinar agora" },
      { name: "Plano Semanal", price: "R$ 29", period: "/semana", features: ["Flexibilidade total", "Taxa reduzida", "Suporte padrão", "Sem fidelidade"], highlighted: false, ctaText: "Assinar" },
      { name: "Plano Diário", price: "R$ 9", period: "/dia", features: ["Ideal para fins de semana", "Ativação imediata", "Suporte online", "Cancelamento livre"], highlighted: false, ctaText: "Assinar" },
    ],
  },
  franquias: {
    benefits: [
      { icon: "DollarSign", title: "Baixo Investimento", description: "Invista a partir de R$ 20 mil e entre num mercado bilionário de mobilidade urbana." },
      { icon: "TrendingUp", title: "Alta Lucratividade", description: "Margens superiores a 40% com modelo de negócio comprovado em múltiplas cidades." },
      { icon: "Clock", title: "Retorno Rápido", description: "ROI médio em 8 meses com suporte total da nossa equipe de expansão." },
      { icon: "Smartphone", title: "100% Digital", description: "Operação totalmente digital, sem necessidade de ponto físico." },
      { icon: "MapPin", title: "Exclusividade Territorial", description: "Área exclusiva garantida por contrato com proteção de zona de operação." },
      { icon: "Zap", title: "Escalável", description: "Expanda para novas cidades mantendo a estrutura enxuta." },
    ],
    packageItems: [
      { icon: "Smartphone", title: "Apps iOS e Android", description: "Aplicativos completos para passageiro e motorista com sua marca." },
      { icon: "Monitor", title: "Painel Administrativo", description: "Dashboard completo para gestão da operação em tempo real." },
      { icon: "DollarSign", title: "Gestão Financeira", description: "Repasse automático, split de pagamentos e relatórios financeiros." },
      { icon: "Megaphone", title: "Material de Marketing", description: "Kit completo com identidade visual, redes sociais e material impresso." },
      { icon: "Scale", title: "Suporte Jurídico", description: "Contratos, termos e conformidade legal para toda a operação." },
      { icon: "GraduationCap", title: "Universidade TechDriver", description: "Treinamento completo online para você e sua equipe." },
    ],
    timeline: [
      { step: 1, title: "Análise e Aprovação", description: "Avaliamos seu perfil, cidade e capital disponível em até 48 horas." },
      { step: 2, title: "Contrato e Pagamento", description: "Assinatura digital do contrato e liberação do acesso à plataforma." },
      { step: 3, title: "Treinamento Completo", description: "7 dias de treinamento intensivo online com nossa equipe especializada." },
      { step: 4, title: "Lançamento na Cidade", description: "Go-live com suporte dedicado e campanha de divulgação inicial inclusa." },
    ],
  },
  contato: {
    title: "Pronto para transformar a mobilidade na sua cidade?",
    subtitle: "Preencha o formulário e um de nossos consultores entrará em contato.",
    bullets: ["Consultoria gratuita e personalizada", "Demonstração do painel administrativo", "Planilha de viabilidade econômica"],
    interestOptions: ["Quero abrir uma Franquia", "Quero contratar White-Label (Marca Própria)", "Sou Motorista", "Outros assuntos"],
    submitLabel: "Receber Atendimento",
    successTitle: "Solicitação Recebida!",
    successMessage: "Nossa equipe de expansão recebeu seus dados e entrará em contato via WhatsApp em breve.",
  },
  footer: {
    tagline: "TechDriver",
    description: "A plataforma SaaS completa para lançar e operar seu aplicativo de transporte.",
    columns: [
      { title: "Soluções", links: [{ label: "Franquias", href: "/franquias" }, { label: "White-Label", href: "/white-label" }, { label: "Para Motoristas", href: "/motorista" }, { label: "Funcionalidades", href: "/funcionalidades" }] },
      { title: "Empresa", links: [{ label: "Sobre nós", href: "/#sobre" }, { label: "Presença", href: "/#presenca" }, { label: "Depoimentos", href: "/#depoimentos" }, { label: "Blog", href: "#" }] },
      { title: "Suporte", links: [{ label: "Contato", href: "/contato" }, { label: "Central de ajuda", href: "#" }, { label: "Status do sistema", href: "#" }, { label: "LGPD", href: "#" }] },
    ],
    socials: [
      { platform: "Instagram", url: "https://instagram.com/techdriver" },
      { platform: "LinkedIn", url: "https://linkedin.com/company/techdriver" },
      { platform: "WhatsApp", url: "https://wa.me/5511999999999" },
      { platform: "YouTube", url: "https://youtube.com/@techdriver" },
    ],
    copyright: `© ${new Date().getFullYear()} TechDriver. Todos os direitos reservados.`,
  },
};

/* ─────────────────────────────────────────────
   SEÇÕES (nav lateral)
───────────────────────────────────────────── */
const SECTIONS = [
  { key: "hero", label: "Hero / Início", icon: <Home className="w-4 h-4" /> },
  { key: "sobre", label: "Sobre", icon: <Info className="w-4 h-4" /> },
  { key: "produtos", label: "Produtos", icon: <Package className="w-4 h-4" /> },
  { key: "funcionalidades", label: "Funcionalidades", icon: <Zap className="w-4 h-4" /> },
  { key: "presenca", label: "Presença / Cidades", icon: <MapPin className="w-4 h-4" /> },
  { key: "social-proof", label: "Social Proof", icon: <Star className="w-4 h-4" /> },
  { key: "planos-motoristas", label: "Planos Motoristas", icon: <Car className="w-4 h-4" /> },
  { key: "franquias", label: "Franquias", icon: <Building2 className="w-4 h-4" /> },
  { key: "contato", label: "Contato", icon: <Mail className="w-4 h-4" /> },
  { key: "footer", label: "Footer", icon: <Layout className="w-4 h-4" /> },
];

/* ─────────────────────────────────────────────
   UTILITÁRIOS DE FORMULÁRIO
───────────────────────────────────────────── */
const inp = "w-full bg-neutral-800 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-[#0055FF] transition-colors";
const ta = `${inp} resize-none`;
const label = "block text-xs text-neutral-400 mb-1 uppercase tracking-wider";

function F({ l, children }: { l: string; children: React.ReactNode }) {
  return <div><p className={label}>{l}</p>{children}</div>;
}

function Inp({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder?: string }) {
  return <input className={inp} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} />;
}

function Ta({ value, onChange, rows = 3 }: { value: string; onChange: (v: string) => void; rows?: number }) {
  return <textarea className={ta} rows={rows} value={value} onChange={(e) => onChange(e.target.value)} />;
}

function StringList({ items, onChange, placeholder }: { items: string[]; onChange: (v: string[]) => void; placeholder?: string }) {
  const update = (i: number, v: string) => { const n = [...items]; n[i] = v; onChange(n); };
  const remove = (i: number) => onChange(items.filter((_, idx) => idx !== i));
  const add = () => onChange([...items, ""]);
  return (
    <div className="space-y-2">
      {items.map((item, i) => (
        <div key={i} className="flex gap-2">
          <input className={inp} value={item} onChange={(e) => update(i, e.target.value)} placeholder={placeholder} />
          <button onClick={() => remove(i)} className="p-2 rounded-lg bg-red-500/20 hover:bg-red-500/40 text-red-400 transition-colors shrink-0"><Trash2 className="w-4 h-4" /></button>
        </div>
      ))}
      <button onClick={add} className="flex items-center gap-1.5 text-xs text-[#0055FF] hover:text-blue-300 transition-colors"><Plus className="w-3.5 h-3.5" />Adicionar item</button>
    </div>
  );
}

function Card({ title, onRemove, onMoveUp, onMoveDown, children }: { title: string; onRemove?: () => void; onMoveUp?: () => void; onMoveDown?: () => void; children: React.ReactNode }) {
  return (
    <div className="bg-neutral-800 border border-neutral-700 rounded-xl p-4 space-y-3">
      <div className="flex items-center justify-between">
        <p className="text-sm font-semibold text-white">{title}</p>
        <div className="flex gap-1">
          {onMoveUp && <button onClick={onMoveUp} className="p-1.5 rounded text-neutral-500 hover:text-white hover:bg-neutral-700 transition-colors"><ChevronUp className="w-3.5 h-3.5" /></button>}
          {onMoveDown && <button onClick={onMoveDown} className="p-1.5 rounded text-neutral-500 hover:text-white hover:bg-neutral-700 transition-colors"><ChevronDown className="w-3.5 h-3.5" /></button>}
          {onRemove && <button onClick={onRemove} className="p-1.5 rounded text-red-400 hover:bg-red-500/20 transition-colors"><Trash2 className="w-3.5 h-3.5" /></button>}
        </div>
      </div>
      {children}
    </div>
  );
}

function SaveBar({ saving, saved, onSave }: { saving: boolean; saved: boolean; onSave: () => void }) {
  return (
    <div className="sticky bottom-0 left-0 right-0 bg-neutral-900/95 backdrop-blur border-t border-neutral-700 px-6 py-3 flex items-center justify-between">
      <span className="text-xs text-neutral-500">Alterações não salvas serão perdidas ao trocar de seção</span>
      <button onClick={onSave} disabled={saving} className="flex items-center gap-2 px-5 py-2 rounded-xl bg-[#0055FF] hover:bg-[#1A6BFF] text-white text-sm font-semibold transition-all disabled:opacity-60">
        {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : saved ? <CheckCircle className="w-4 h-4" /> : <Save className="w-4 h-4" />}
        {saving ? "Salvando..." : saved ? "Salvo!" : "Salvar alterações"}
      </button>
    </div>
  );
}

/* ─────────────────────────────────────────────
   EDITORES POR SEÇÃO
───────────────────────────────────────────── */

function HeroEditor({ data, set }: { data: any; set: (d: any) => void }) {
  const slides: Slide[] = data.slides ?? [];
  const upd = (i: number, f: Partial<Slide>) => { const n = [...slides]; n[i] = { ...n[i], ...f }; set({ ...data, slides: n }); };
  const updCta = (i: number, cta: "primaryCta" | "secondaryCta", f: Partial<{text: string; link: string}>) => { const n = [...slides]; n[i] = { ...n[i], [cta]: { ...n[i][cta], ...f } }; set({ ...data, slides: n }); };
  const add = () => set({ ...data, slides: [...slides, { id: Date.now(), badge: "", title: "", subtitle: "", description: "", primaryCta: { text: "", link: "" }, secondaryCta: { text: "", link: "" } }] });
  const remove = (i: number) => set({ ...data, slides: slides.filter((_, idx) => idx !== i) });
  return (
    <div className="space-y-4">
      {slides.map((s, i) => (
        <Card key={s.id} title={`Slide ${i + 1}`} onRemove={() => remove(i)}>
          <div className="grid grid-cols-2 gap-3">
            <F l="Badge / Etiqueta"><Inp value={s.badge} onChange={(v) => upd(i, { badge: v })} /></F>
            <F l="Título principal"><Inp value={s.title} onChange={(v) => upd(i, { title: v })} /></F>
            <F l="Subtítulo"><Inp value={s.subtitle} onChange={(v) => upd(i, { subtitle: v })} /></F>
            <F l="Descrição"><Inp value={s.description} onChange={(v) => upd(i, { description: v })} /></F>
            <F l="CTA Primário — Texto"><Inp value={s.primaryCta.text} onChange={(v) => updCta(i, "primaryCta", { text: v })} /></F>
            <F l="CTA Primário — Link"><Inp value={s.primaryCta.link} onChange={(v) => updCta(i, "primaryCta", { link: v })} placeholder="/franquias" /></F>
            <F l="CTA Secundário — Texto"><Inp value={s.secondaryCta.text} onChange={(v) => updCta(i, "secondaryCta", { text: v })} /></F>
            <F l="CTA Secundário — Link"><Inp value={s.secondaryCta.link} onChange={(v) => updCta(i, "secondaryCta", { link: v })} placeholder="/white-label" /></F>
          </div>
        </Card>
      ))}
      <button onClick={add} className="flex items-center gap-2 px-4 py-2 rounded-xl border border-dashed border-neutral-600 text-neutral-400 hover:text-white hover:border-[#0055FF] transition-all text-sm w-full justify-center"><Plus className="w-4 h-4" />Adicionar slide</button>
    </div>
  );
}

function SobreEditor({ data, set }: { data: any; set: (d: any) => void }) {
  const pillars: Pillar[] = data.pillars ?? [];
  const updPillar = (i: number, f: Partial<Pillar>) => { const n = [...pillars]; n[i] = { ...n[i], ...f }; set({ ...data, pillars: n }); };
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <F l="Badge"><Inp value={data.badge ?? ""} onChange={(v) => set({ ...data, badge: v })} /></F>
        <F l="Título"><Inp value={data.title ?? ""} onChange={(v) => set({ ...data, title: v })} /></F>
        <F l="Destaque do título (cor azul)"><Inp value={data.titleHighlight ?? ""} onChange={(v) => set({ ...data, titleHighlight: v })} /></F>
      </div>
      <F l="Descrição principal"><Ta value={data.description ?? ""} onChange={(v) => set({ ...data, description: v })} /></F>
      <p className="text-xs text-neutral-400 uppercase tracking-wider mt-2">Pilares (3 cards)</p>
      {pillars.map((p, i) => (
        <Card key={i} title={`Pilar ${i + 1}`}>
          <div className="grid grid-cols-2 gap-3">
            <F l="Ícone (nome Lucide)"><Inp value={p.icon} onChange={(v) => updPillar(i, { icon: v })} placeholder="Headset" /></F>
            <F l="Título"><Inp value={p.title} onChange={(v) => updPillar(i, { title: v })} /></F>
          </div>
          <F l="Descrição"><Ta value={p.description} onChange={(v) => updPillar(i, { description: v })} rows={2} /></F>
        </Card>
      ))}
    </div>
  );
}

function ProdutosEditor({ data, set }: { data: any; set: (d: any) => void }) {
  const cards: ProductCard[] = data.cards ?? [];
  const upd = (i: number, f: Partial<ProductCard>) => { const n = [...cards]; n[i] = { ...n[i], ...f }; set({ ...data, cards: n }); };
  return (
    <div className="space-y-4">
      {cards.map((c, i) => (
        <Card key={i} title={`Card ${i + 1} — ${c.title || "Sem título"}`}>
          <div className="grid grid-cols-2 gap-3">
            <F l="Ícone (Lucide)"><Inp value={c.icon} onChange={(v) => upd(i, { icon: v })} /></F>
            <F l="Título"><Inp value={c.title} onChange={(v) => upd(i, { title: v })} /></F>
            <F l="Subtítulo"><Inp value={c.subtitle} onChange={(v) => upd(i, { subtitle: v })} /></F>
            <F l="CTA — Texto"><Inp value={c.ctaText} onChange={(v) => upd(i, { ctaText: v })} /></F>
            <F l="CTA — Link"><Inp value={c.ctaLink} onChange={(v) => upd(i, { ctaLink: v })} /></F>
            <F l="Destaque?">
              <button onClick={() => upd(i, { highlighted: !c.highlighted })} className={`px-3 py-2 rounded-lg text-xs font-bold border transition-all ${c.highlighted ? "bg-[#0055FF] text-white border-[#0047DD]" : "bg-neutral-800 text-neutral-400 border-neutral-600"}`}>
                {c.highlighted ? "✓ Destacado" : "Não destacado"}
              </button>
            </F>
          </div>
          <F l="Descrição"><Ta value={c.description} onChange={(v) => upd(i, { description: v })} rows={2} /></F>
          <F l="Features (uma por linha)">
            <StringList items={c.features} onChange={(v) => upd(i, { features: v })} placeholder="Feature..." />
          </F>
        </Card>
      ))}
    </div>
  );
}

function FuncionalidadesEditor({ data, set }: { data: any; set: (d: any) => void }) {
  const items: Feature[] = data.items ?? [];
  const upd = (i: number, f: Partial<Feature>) => { const n = [...items]; n[i] = { ...n[i], ...f }; set({ ...data, items: n }); };
  const add = () => set({ ...data, items: [...items, { icon: "", title: "", description: "" }] });
  const remove = (i: number) => set({ ...data, items: items.filter((_, idx) => idx !== i) });
  return (
    <div className="space-y-3">
      {items.map((it, i) => (
        <Card key={i} title={`Feature ${i + 1}`} onRemove={() => remove(i)}>
          <div className="grid grid-cols-2 gap-3">
            <F l="Ícone (Lucide)"><Inp value={it.icon} onChange={(v) => upd(i, { icon: v })} placeholder="Zap" /></F>
            <F l="Título"><Inp value={it.title} onChange={(v) => upd(i, { title: v })} /></F>
          </div>
          <F l="Descrição"><Ta value={it.description} onChange={(v) => upd(i, { description: v })} rows={2} /></F>
        </Card>
      ))}
      <button onClick={add} className="flex items-center gap-2 px-4 py-2 rounded-xl border border-dashed border-neutral-600 text-neutral-400 hover:text-white hover:border-[#0055FF] transition-all text-sm w-full justify-center"><Plus className="w-4 h-4" />Adicionar funcionalidade</button>
    </div>
  );
}

function PresencaEditor({ data, set }: { data: any; set: (d: any) => void }) {
  return (
    <div className="space-y-6">
      {[
        { key: "operando", label: "✅ Em Operação", color: "text-green-400" },
        { key: "proximas", label: "🕐 Próximas Cidades", color: "text-yellow-400" },
        { key: "altaDemanda", label: "🔥 Alta Demanda", color: "text-red-400" },
      ].map(({ key, label: l, color }) => (
        <div key={key}>
          <p className={`text-sm font-bold mb-2 ${color}`}>{l}</p>
          <StringList items={data[key] ?? []} onChange={(v) => set({ ...data, [key]: v })} placeholder="Cidade/UF" />
        </div>
      ))}
    </div>
  );
}

function SocialProofEditor({ data, set }: { data: any; set: (d: any) => void }) {
  const stats: Stat[] = data.stats ?? [];
  const testimonials: Testimonial[] = data.testimonials ?? [];
  const updStat = (i: number, f: Partial<Stat>) => { const n = [...stats]; n[i] = { ...n[i], ...f }; set({ ...data, stats: n }); };
  const updTest = (i: number, f: Partial<Testimonial>) => { const n = [...testimonials]; n[i] = { ...n[i], ...f }; set({ ...data, testimonials: n }); };
  const addTest = () => set({ ...data, testimonials: [...testimonials, { name: "", role: "", company: "", text: "", rating: 5 }] });
  const removeTest = (i: number) => set({ ...data, testimonials: testimonials.filter((_, idx) => idx !== i) });
  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm font-bold text-white mb-3">Estatísticas (4 cards)</p>
        <div className="grid grid-cols-2 gap-3">
          {stats.map((s, i) => (
            <Card key={i} title={`Stat ${i + 1}`}>
              <F l="Valor"><Inp value={s.value} onChange={(v) => updStat(i, { value: v })} placeholder="10k+" /></F>
              <F l="Rótulo"><Inp value={s.label} onChange={(v) => updStat(i, { label: v })} placeholder="Motoristas Parceiros" /></F>
            </Card>
          ))}
        </div>
      </div>
      <div>
        <p className="text-sm font-bold text-white mb-3">Depoimentos</p>
        <div className="space-y-3">
          {testimonials.map((t, i) => (
            <Card key={i} title={`Depoimento ${i + 1}`} onRemove={() => removeTest(i)}>
              <div className="grid grid-cols-2 gap-3">
                <F l="Nome"><Inp value={t.name} onChange={(v) => updTest(i, { name: v })} /></F>
                <F l="Cargo"><Inp value={t.role} onChange={(v) => updTest(i, { role: v })} /></F>
                <F l="Empresa"><Inp value={t.company} onChange={(v) => updTest(i, { company: v })} /></F>
                <F l="Avaliação (1-5)">
                  <select className={inp} value={t.rating} onChange={(e) => updTest(i, { rating: +e.target.value })}>
                    {[1,2,3,4,5].map(n => <option key={n} value={n}>{n} estrela{n > 1 ? "s" : ""}</option>)}
                  </select>
                </F>
              </div>
              <F l="Texto do depoimento"><Ta value={t.text} onChange={(v) => updTest(i, { text: v })} rows={3} /></F>
            </Card>
          ))}
          <button onClick={addTest} className="flex items-center gap-2 px-4 py-2 rounded-xl border border-dashed border-neutral-600 text-neutral-400 hover:text-white hover:border-[#0055FF] transition-all text-sm w-full justify-center"><Plus className="w-4 h-4" />Adicionar depoimento</button>
        </div>
      </div>
    </div>
  );
}

function PlanosEditor({ data, set }: { data: any; set: (d: any) => void }) {
  const plans: DriverPlan[] = data.plans ?? [];
  const upd = (i: number, f: Partial<DriverPlan>) => { const n = [...plans]; n[i] = { ...n[i], ...f }; set({ ...data, plans: n }); };
  const add = () => set({ ...data, plans: [...plans, { name: "", price: "", period: "", features: [], highlighted: false, ctaText: "" }] });
  const remove = (i: number) => set({ ...data, plans: plans.filter((_, idx) => idx !== i) });
  return (
    <div className="space-y-3">
      {plans.map((p, i) => (
        <Card key={i} title={`Plano ${i + 1} — ${p.name || "Sem nome"}`} onRemove={() => remove(i)}>
          <div className="grid grid-cols-2 gap-3">
            <F l="Nome do plano"><Inp value={p.name} onChange={(v) => upd(i, { name: v })} placeholder="Plano Básico" /></F>
            <F l="Preço"><Inp value={p.price} onChange={(v) => upd(i, { price: v })} placeholder="R$ 89" /></F>
            <F l="Período"><Inp value={p.period} onChange={(v) => upd(i, { period: v })} placeholder="/mês" /></F>
            <F l="Texto do botão"><Inp value={p.ctaText} onChange={(v) => upd(i, { ctaText: v })} placeholder="Assinar agora" /></F>
            <F l="Plano em destaque?">
              <button onClick={() => upd(i, { highlighted: !p.highlighted })} className={`px-3 py-2 rounded-lg text-xs font-bold border transition-all ${p.highlighted ? "bg-[#0055FF] text-white border-[#0047DD]" : "bg-neutral-800 text-neutral-400 border-neutral-600"}`}>
                {p.highlighted ? "✓ Destacado" : "Não destacado"}
              </button>
            </F>
          </div>
          <F l="Benefícios inclusos">
            <StringList items={p.features} onChange={(v) => upd(i, { features: v })} placeholder="Benefício..." />
          </F>
        </Card>
      ))}
      <button onClick={add} className="flex items-center gap-2 px-4 py-2 rounded-xl border border-dashed border-neutral-600 text-neutral-400 hover:text-white hover:border-[#0055FF] transition-all text-sm w-full justify-center"><Plus className="w-4 h-4" />Adicionar plano</button>
    </div>
  );
}

function FranquiasEditor({ data, set }: { data: any; set: (d: any) => void }) {
  const benefits: FranchiseBenefit[] = data.benefits ?? [];
  const pkg: FranchisePackageItem[] = data.packageItems ?? [];
  const timeline: FranchiseTimelineStep[] = data.timeline ?? [];
  const updArr = (field: string, arr: any[], i: number, f: any) => { const n = [...arr]; n[i] = { ...n[i], ...f }; set({ ...data, [field]: n }); };
  const addItem = (field: string, def: any) => set({ ...data, [field]: [...(data[field] ?? []), def] });
  const removeItem = (field: string, arr: any[], i: number) => set({ ...data, [field]: arr.filter((_, idx) => idx !== i) });
  return (
    <div className="space-y-8">
      {[
        { title: "Benefícios (cards)", field: "benefits", arr: benefits, def: { icon: "", title: "", description: "" } },
        { title: "Pacote incluso", field: "packageItems", arr: pkg, def: { icon: "", title: "", description: "" } },
      ].map(({ title, field, arr, def }) => (
        <div key={field}>
          <p className="text-sm font-bold text-white mb-3">{title}</p>
          <div className="space-y-3">
            {arr.map((item: any, i: number) => (
              <Card key={i} title={item.title || `Item ${i + 1}`} onRemove={() => removeItem(field, arr, i)}>
                <div className="grid grid-cols-2 gap-3">
                  <F l="Ícone (Lucide)"><Inp value={item.icon} onChange={(v) => updArr(field, arr, i, { icon: v })} /></F>
                  <F l="Título"><Inp value={item.title} onChange={(v) => updArr(field, arr, i, { title: v })} /></F>
                </div>
                <F l="Descrição"><Ta value={item.description} onChange={(v) => updArr(field, arr, i, { description: v })} rows={2} /></F>
              </Card>
            ))}
            <button onClick={() => addItem(field, def)} className="flex items-center gap-2 px-4 py-2 rounded-xl border border-dashed border-neutral-600 text-neutral-400 hover:text-white hover:border-[#0055FF] transition-all text-sm w-full justify-center"><Plus className="w-4 h-4" />Adicionar</button>
          </div>
        </div>
      ))}
      <div>
        <p className="text-sm font-bold text-white mb-3">Timeline (passos)</p>
        <div className="space-y-3">
          {timeline.map((step, i) => (
            <Card key={i} title={`Passo ${step.step} — ${step.title || ""}`} onRemove={() => removeItem("timeline", timeline, i)}>
              <div className="grid grid-cols-3 gap-3">
                <F l="Número"><Inp value={String(step.step)} onChange={(v) => updArr("timeline", timeline, i, { step: +v })} /></F>
                <div className="col-span-2"><F l="Título"><Inp value={step.title} onChange={(v) => updArr("timeline", timeline, i, { title: v })} /></F></div>
              </div>
              <F l="Descrição"><Ta value={step.description} onChange={(v) => updArr("timeline", timeline, i, { description: v })} rows={2} /></F>
            </Card>
          ))}
          <button onClick={() => addItem("timeline", { step: timeline.length + 1, title: "", description: "" })} className="flex items-center gap-2 px-4 py-2 rounded-xl border border-dashed border-neutral-600 text-neutral-400 hover:text-white hover:border-[#0055FF] transition-all text-sm w-full justify-center"><Plus className="w-4 h-4" />Adicionar passo</button>
        </div>
      </div>
    </div>
  );
}

function ContatoEditor({ data, set }: { data: any; set: (d: any) => void }) {
  return (
    <div className="space-y-4">
      <F l="Título principal"><Inp value={data.title ?? ""} onChange={(v) => set({ ...data, title: v })} /></F>
      <F l="Subtítulo"><Ta value={data.subtitle ?? ""} onChange={(v) => set({ ...data, subtitle: v })} rows={2} /></F>
      <F l="Bullets informativos">
        <StringList items={data.bullets ?? []} onChange={(v) => set({ ...data, bullets: v })} placeholder="Consultoria gratuita..." />
      </F>
      <F l="Opções do select Interesse">
        <StringList items={data.interestOptions ?? []} onChange={(v) => set({ ...data, interestOptions: v })} placeholder="Quero abrir uma Franquia" />
      </F>
      <div className="grid grid-cols-2 gap-3">
        <F l="Texto do botão de envio"><Inp value={data.submitLabel ?? ""} onChange={(v) => set({ ...data, submitLabel: v })} /></F>
        <F l="Título de sucesso"><Inp value={data.successTitle ?? ""} onChange={(v) => set({ ...data, successTitle: v })} /></F>
      </div>
      <F l="Mensagem de sucesso"><Ta value={data.successMessage ?? ""} onChange={(v) => set({ ...data, successMessage: v })} rows={2} /></F>
    </div>
  );
}

function FooterEditor({ data, set }: { data: any; set: (d: any) => void }) {
  const columns: FooterColumn[] = data.columns ?? [];
  const socials: SocialLink[] = data.socials ?? [];
  const updCol = (i: number, f: Partial<FooterColumn>) => { const n = [...columns]; n[i] = { ...n[i], ...f }; set({ ...data, columns: n }); };
  const updColLink = (ci: number, li: number, f: Partial<FooterLink>) => {
    const n = [...columns]; n[ci] = { ...n[ci], links: n[ci].links.map((lk, idx) => idx === li ? { ...lk, ...f } : lk) }; set({ ...data, columns: n });
  };
  const addColLink = (ci: number) => { const n = [...columns]; n[ci].links.push({ label: "", href: "" }); set({ ...data, columns: n }); };
  const removeColLink = (ci: number, li: number) => { const n = [...columns]; n[ci].links = n[ci].links.filter((_, idx) => idx !== li); set({ ...data, columns: n }); };
  const updSocial = (i: number, f: Partial<SocialLink>) => { const n = [...socials]; n[i] = { ...n[i], ...f }; set({ ...data, socials: n }); };
  const addSocial = () => set({ ...data, socials: [...socials, { platform: "", url: "" }] });
  const removeSocial = (i: number) => set({ ...data, socials: socials.filter((_, idx) => idx !== i) });
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3">
        <F l="Tagline / Nome"><Inp value={data.tagline ?? ""} onChange={(v) => set({ ...data, tagline: v })} /></F>
        <F l="Copyright"><Inp value={data.copyright ?? ""} onChange={(v) => set({ ...data, copyright: v })} /></F>
      </div>
      <F l="Descrição"><Ta value={data.description ?? ""} onChange={(v) => set({ ...data, description: v })} rows={2} /></F>
      <div>
        <p className="text-sm font-bold text-white mb-3">Colunas de links</p>
        {columns.map((col, ci) => (
          <Card key={ci} title={`Coluna — ${col.title}`}>
            <F l="Título da coluna"><Inp value={col.title} onChange={(v) => updCol(ci, { title: v })} /></F>
            <div className="mt-2 space-y-2">
              {col.links.map((lk, li) => (
                <div key={li} className="flex gap-2">
                  <input className={inp} value={lk.label} onChange={(e) => updColLink(ci, li, { label: e.target.value })} placeholder="Label" />
                  <input className={inp} value={lk.href} onChange={(e) => updColLink(ci, li, { href: e.target.value })} placeholder="/link" />
                  <button onClick={() => removeColLink(ci, li)} className="p-2 rounded-lg bg-red-500/20 hover:bg-red-500/40 text-red-400 transition-colors shrink-0"><Trash2 className="w-4 h-4" /></button>
                </div>
              ))}
              <button onClick={() => addColLink(ci)} className="flex items-center gap-1.5 text-xs text-[#0055FF] hover:text-blue-300 transition-colors"><Plus className="w-3.5 h-3.5" />Adicionar link</button>
            </div>
          </Card>
        ))}
      </div>
      <div>
        <p className="text-sm font-bold text-white mb-3">Redes Sociais</p>
        <div className="space-y-2">
          {socials.map((s, i) => (
            <div key={i} className="flex gap-2">
              <input className={inp} value={s.platform} onChange={(e) => updSocial(i, { platform: e.target.value })} placeholder="Instagram" />
              <input className={`${inp} flex-1`} value={s.url} onChange={(e) => updSocial(i, { url: e.target.value })} placeholder="https://..." />
              <button onClick={() => removeSocial(i)} className="p-2 rounded-lg bg-red-500/20 hover:bg-red-500/40 text-red-400 transition-colors shrink-0"><Trash2 className="w-4 h-4" /></button>
            </div>
          ))}
          <button onClick={addSocial} className="flex items-center gap-1.5 text-xs text-[#0055FF] hover:text-blue-300 transition-colors"><Plus className="w-3.5 h-3.5" />Adicionar rede social</button>
        </div>
      </div>
    </div>
  );
}

/* ─────────────────────────────────────────────
   PÁGINA PRINCIPAL
───────────────────────────────────────────── */
const EDITORS: Record<string, React.FC<{ data: any; set: (d: any) => void }>> = {
  hero: HeroEditor,
  sobre: SobreEditor,
  produtos: ProdutosEditor,
  funcionalidades: FuncionalidadesEditor,
  presenca: PresencaEditor,
  "social-proof": SocialProofEditor,
  "planos-motoristas": PlanosEditor,
  franquias: FranquiasEditor,
  contato: ContatoEditor,
  footer: FooterEditor,
};

const CmsPage: React.FC = () => {
  const [active, setActive] = useState("hero");
  const [contents, setContents] = useState<Record<string, any>>(
    Object.fromEntries(SECTIONS.map((s) => [s.key, DEFAULTS[s.key] ?? {}]))
  );
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedKey, setSavedKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  /* Carregar do backend */
  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get<{ success: boolean; data: { section: string; content: any }[] }>("/website-content");
      if (data.data.length > 0) {
        const merged: Record<string, any> = { ...contents };
        data.data.forEach((row) => { merged[row.section] = row.content; });
        setContents(merged);
      }
    } catch {
      /* backend sem dados ainda — usa defaults */
    } finally {
      setLoading(false);
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { void load(); }, [load]);

  /* Salvar seção ativa */
  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      await api.put(`/website-content/${active}`, { content: contents[active] });
      setSavedKey(active);
      setTimeout(() => setSavedKey(null), 3000);
    } catch {
      setError("Erro ao salvar. Verifique sua conexão.");
    } finally {
      setSaving(false);
    }
  };

  const setSection = (v: any) => setContents((prev) => ({ ...prev, [active]: v }));

  const ActiveEditor = EDITORS[active];
  const activeSection = SECTIONS.find((s) => s.key === active)!;

  return (
    <div className="flex h-full text-white overflow-hidden">

      {/* ── NAV LATERAL ── */}
      <aside className="w-56 shrink-0 bg-neutral-900 border-r border-neutral-800 overflow-y-auto">
        <div className="p-4 border-b border-neutral-800">
          <div className="flex items-center gap-2">
            <Globe className="w-5 h-5 text-[#0055FF]" />
            <span className="text-sm font-bold text-white">CMS do Site</span>
          </div>
          <p className="text-xs text-neutral-500 mt-1">Edite o conteúdo do site institucional</p>
        </div>
        <nav className="p-2 space-y-0.5">
          {SECTIONS.map((s) => (
            <button
              key={s.key}
              onClick={() => setActive(s.key)}
              className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm transition-all text-left ${
                active === s.key
                  ? "bg-[#0055FF] text-white font-semibold"
                  : "text-neutral-400 hover:bg-neutral-800 hover:text-white"
              }`}
            >
              {s.icon}
              <span>{s.label}</span>
              {savedKey === s.key && <CheckCircle className="w-3.5 h-3.5 text-green-400 ml-auto" />}
            </button>
          ))}
        </nav>
      </aside>

      {/* ── ÁREA DE EDIÇÃO ── */}
      <main className="flex-1 flex flex-col overflow-hidden">

        {/* Header da seção */}
        <div className="px-6 py-4 border-b border-neutral-800 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <span className="text-neutral-500">{activeSection.icon}</span>
            <div>
              <h2 className="text-base font-bold">{activeSection.label}</h2>
              <p className="text-xs text-neutral-500">Endpoint: <code className="text-blue-400">PUT /api/v1/website-content/{active}</code></p>
            </div>
          </div>
          {loading && <div className="flex items-center gap-2 text-xs text-neutral-500"><Loader2 className="w-3.5 h-3.5 animate-spin" />Carregando...</div>}
          {error && <div className="flex items-center gap-2 text-xs text-red-400"><AlertCircle className="w-3.5 h-3.5" />{error}</div>}
        </div>

        {/* Editor */}
        <div className="flex-1 overflow-y-auto p-6 pb-0">
          {!loading && ActiveEditor && (
            <ActiveEditor data={contents[active] ?? DEFAULTS[active] ?? {}} set={setSection} />
          )}
        </div>

        {/* Barra de salvar */}
        <SaveBar saving={saving} saved={savedKey === active} onSave={save} />

      </main>
    </div>
  );
};

export default CmsPage;
