import React from "react";
import {
  Pencil,
  Trash2,
  Plus,
  Building2,
  FileText,
  ShieldCheck,
  Network,
  Globe,
  Mail,
  Phone,
  Users,
  Server,
  Cloud,
  Palette,
  Type,
  Calendar,
  BadgeInfo,
} from "lucide-react";

const cardBase =
  "rounded-xl border border-neutral-800 bg-[#05070A]/70 backdrop-blur-xl shadow-lg shadow-black/40 p-5 mb-6";
const title =
  "text-sm md:text-base font-semibold text-white flex items-center gap-2 mb-3";
const actionButtons =
  "flex items-center gap-2 text-[11px] text-neutral-400 hover:text-cyan-300 transition cursor-pointer";
const row =
  "flex justify-between items-center py-2 border-b border-neutral-800 last:border-b-0";
const rowLabel = "text-xs text-neutral-300";
const rowValue = "text-xs text-neutral-400";
const iconBtn =
  "w-4 h-4 cursor-pointer hover:text-cyan-300 transition-all duration-200";

const InformacoesDaEmpresa: React.FC = () => {
  return (
    <div className="w-full h-full overflow-y-auto px-4 md:px-6 py-6 max-w-[1100px] mx-auto">

      {/* ========================================================== */}
      {/* 1️⃣ CABEÇALHO INSTITUCIONAL */}
      {/* ========================================================== */}
      <section className={cardBase}>
        <div className="flex items-center justify-between mb-4">
          <h2 className={title}>
            <Building2 className="w-5 h-5 text-cyan-400" /> Informações
            Institucionais
          </h2>

          <button
            type="button"
            className="
              px-4 py-2 rounded-lg bg-cyan-500/20 border border-cyan-400 text-cyan-300
              text-[11px] hover:bg-cyan-500/30 transition-all
            "
          >
            Editar Informações Institucionais
          </button>
        </div>

        {/* Linhas */}
        {[
          ["Nome da Empresa", "TechDriver Tecnologia LTDA"],
          ["Razão Social", "TechDriver Mobilidade Urbana LTDA"],
          ["CNPJ", "00.000.000/0001-00"],
          ["Responsável Legal", "Fábio Almeida"],
          ["Data de Fundação", "10/01/2020"],
          ["Status Jurídico", "Ativa — Regular"],
        ].map(([label, value]) => (
          <div key={label} className={row}>
            <div>
              <p className={rowLabel}>{label}</p>
              <p className={rowValue}>{value}</p>
            </div>

            <div className="flex items-center gap-3">
              <Pencil className={iconBtn} />
              <Trash2 className={iconBtn} />
            </div>
          </div>
        ))}
      </section>

      {/* ========================================================== */}
      {/* 2️⃣ IDENTIDADE DA MARCA */}
      {/* ========================================================== */}
      <section className={cardBase}>
        <div className="flex items-center justify-between mb-4">
          <h2 className={title}>
            <Palette className="w-5 h-5 text-cyan-400" /> Identidade da Marca
          </h2>

          <button
            className="
              px-4 py-2 rounded-lg bg-cyan-500/20 border border-cyan-400 text-cyan-300
              text-[11px] hover:bg-cyan-500/30
            "
          >
            Atualizar Branding
          </button>
        </div>

        {/* LOGOS */}
        <div className={row}>
          <p className={rowLabel}>Logo Light & Dark</p>
          <div className="flex items-center gap-3">
            <Pencil className={iconBtn} />
            <Trash2 className={iconBtn} />
            <Plus className={iconBtn} />
          </div>
        </div>

        {/* PALETA */}
        <div className={row}>
          <p className={rowLabel}>Paleta Oficial</p>
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1">
              <span className="w-4 h-4 rounded bg-cyan-400" />
              <span className="w-4 h-4 rounded bg-neutral-700" />
              <span className="w-4 h-4 rounded bg-black" />
            </div>
            <Pencil className={iconBtn} />
            <Trash2 className={iconBtn} />
            <Plus className={iconBtn} />
          </div>
        </div>

        {/* TIPOGRAFIA */}
        <div className={row}>
          <p className={rowLabel}>Tipografia Oficial</p>
          <div className="flex items-center gap-3">
            <Type className="w-4 h-4 text-neutral-400" />
            <Pencil className={iconBtn} />
            <Trash2 className={iconBtn} />
            <Plus className={iconBtn} />
          </div>
        </div>

        {/* SLOGAN */}
        <div className={row}>
          <p className={rowLabel}>Slogan</p>
          <p className={rowValue}>Mobilidade para todos.</p>

          <div className="flex items-center gap-3">
            <Pencil className={iconBtn} />
            <Trash2 className={iconBtn} />
            <Plus className={iconBtn} />
          </div>
        </div>

        {/* DIRETRIZES */}
        <div className={row}>
          <p className={rowLabel}>Diretrizes rápidas</p>
          <p className={rowValue}>Manual de marca, boas práticas, assets.</p>

          <div className="flex items-center gap-3">
            <Pencil className={iconBtn} />
            <Trash2 className={iconBtn} />
            <Plus className={iconBtn} />
          </div>
        </div>
      </section>

      {/* ========================================================== */}
      {/* 3️⃣ DADOS JURÍDICOS */}
      {/* ========================================================== */}
      <section className={cardBase}>
        <h2 className={title}>
          <FileText className="w-5 h-5 text-cyan-400" /> Dados Jurídicos & Legais
        </h2>

        {[
          ["Razão Social", "TechDriver Mobilidade LTDA"],
          ["Nome Fantasia", "TechDriver"],
          ["CNPJ", "00.000.000/0001-00"],
          ["Inscrições", "Estadual / Municipal"],
          ["Endereço da Matriz", "Rua Exemplo, 123 — São Paulo/SP"],
          ["CNAE", "4929-9/02"],
          ["Regime Jurídico", "LTDA"],
          ["DPO — LGPD", "João Oliveira"],
        ].map(([label, value]) => (
          <div key={label} className={row}>
            <div>
              <p className={rowLabel}>{label}</p>
              <p className={rowValue}>{value}</p>
            </div>
            <div className="flex items-center gap-3">
              <Pencil className={iconBtn} />
              <Trash2 className={iconBtn} />
            </div>
          </div>
        ))}

        <div className="flex justify-center mt-3">
          <button
            className="flex items-center gap-2 text-[11px] text-cyan-300 hover:text-white transition"
          >
            <Plus className="w-4 h-4" /> Adicionar novo dado jurídico
          </button>
        </div>
      </section>

      {/* ========================================================== */}
      {/* 4️⃣ ESTRUTURA SOCIETÁRIA */}
      {/* ========================================================== */}
      <section className={cardBase}>
        <h2 className={title}>
          <Users className="w-5 h-5 text-cyan-400" /> Estrutura Societária
        </h2>

        {/* Sócios */}
        <div className={row}>
          <p className={rowLabel}>Sócios</p>
          <div className="flex items-center gap-3">
            <Pencil className={iconBtn} />
            <Trash2 className={iconBtn} />
            <Plus className={iconBtn} />
          </div>
        </div>

        {/* Administradores */}
        <div className={row}>
          <p className={rowLabel}>Administradores</p>
          <div className="flex items-center gap-3">
            <Pencil className={iconBtn} />
            <Trash2 className={iconBtn} />
            <Plus className={iconBtn} />
          </div>
        </div>

        {/* Organograma */}
        <div className={row}>
          <p className={rowLabel}>Organograma</p>
          <div className="flex items-center gap-3">
            <Network className="w-4 h-4 text-neutral-400" />
            <Pencil className={iconBtn} />
            <Trash2 className={iconBtn} />
            <Plus className={iconBtn} />
          </div>
        </div>
      </section>

      {/* ========================================================== */}
      {/* 5️⃣ CANAIS OFICIAIS */}
      {/* ========================================================== */}
      <section className={cardBase}>
        <h2 className={title}>
          <Mail className="w-5 h-5 text-cyan-400" /> Canais Oficiais da Empresa
        </h2>

        {[
          ["E-mail Corporativo", "contato@techdriver.com"],
          ["Suporte", "suporte@techdriver.com"],
          ["Comercial", "vendas@techdriver.com"],
          ["WhatsApp", "(11) 99999-0000"],
          ["Redes Sociais", "@TechDriverOficial"],
          ["Site", "www.techdriver.com"],
          ["Apps", "Android / iOS"],
        ].map(([label, value]) => (
          <div key={label} className={row}>
            <div>
              <p className={rowLabel}>{label}</p>
              <p className={rowValue}>{value}</p>
            </div>
            <div className="flex items-center gap-3">
              <Pencil className={iconBtn} />
              <Trash2 className={iconBtn} />
            </div>
          </div>
        ))}

        <div className="flex justify-center mt-3">
          <button className="flex items-center gap-2 text-[11px] text-cyan-300">
            <Plus className="w-4 h-4" /> Adicionar novo canal
          </button>
        </div>
      </section>

      {/* ========================================================== */}
      {/* 6️⃣ CONFIGURAÇÕES MATRIZ */}
      {/* ========================================================== */}
      <section className={cardBase}>
        <h2 className={title}>
          <Settings className="w-5 h-5 text-cyan-400" /> Configurações da Matriz
        </h2>

        {[
          ["Cidade Base", "São Paulo — SP"],
          ["Regiões Atendidas", "Sudeste, Sul e Nordeste"],
          ["Modalidades de Operação", "Corridas / Entregas / White Label"],
          ["Início das Operações", "2020"],
          ["Funcionários Internos", "86"],
          ["Franquias Ativas", "42"],
          ["Políticas Institucionais", "Código interno + compliance"],
        ].map(([label, value]) => (
          <div key={label} className={row}>
            <div>
              <p className={rowLabel}>{label}</p>
              <p className={rowValue}>{value}</p>
            </div>
            <div className="flex items-center gap-3">
              <Pencil className={iconBtn} />
              <Trash2 className={iconBtn} />
            </div>
          </div>
        ))}

        <div className="flex justify-center mt-3">
          <button className="flex items-center gap-2 text-[11px] text-cyan-300">
            <Plus className="w-4 h-4" /> Adicionar nova configuração
          </button>
        </div>
      </section>

      {/* ========================================================== */}
      {/* 7️⃣ COMPLIANCE & DOCUMENTAÇÕES */}
      {/* ========================================================== */}
      <section className={cardBase}>
        <h2 className={title}>
          <ShieldCheck className="w-5 h-5 text-cyan-400" /> Compliance & Documentações
        </h2>

        {[
          ["Certificações", "ISO / Certificados digitais"],
          ["Contratos Modelo", "Comercial / Franquia / Parcerias"],
          ["Termos & Políticas", "Privacidade / Uso / LGPD"],
          ["Auditorias", "Financeira / LGPD — venc. 30 dias"],
        ].map(([label, value]) => (
          <div key={label} className={row}>
            <div>
              <p className={rowLabel}>{label}</p>
              <p className={rowValue}>{value}</p>
            </div>

            <div className="flex items-center gap-3">
              <Pencil className={iconBtn} />
              <Trash2 className={iconBtn} />
            </div>
          </div>
        ))}

        <div className="flex justify-center mt-3">
          <button className="flex items-center gap-2 text-[11px] text-cyan-300">
            <Plus className="w-4 h-4" /> Adicionar novo documento
          </button>
        </div>
      </section>

      {/* ========================================================== */}
      {/* 8️⃣ INFRAESTRUTURA PÚBLICA */}
      {/* ========================================================== */}
      <section className={cardBase}>
        <h2 className={title}>
          <Server className="w-5 h-5 text-cyan-400" /> Infraestrutura Pública
        </h2>

        {[
          ["Domínio Principal", "techdriver.com"],
          ["Subdomínios", "api.techdriver.com / painel.techdriver.com"],
          ["Status de Hospedagem", "Ativa — Cloud AWS"],
          ["Status do E-mail", "Operacional"],
          ["Versão dos Apps", "Motorista 2.4.1 / Passageiro 1.9.8"],
          ["Última Atualização", "Há 3 dias"],
        ].map(([label, value]) => (
          <div key={label} className={row}>
            <div>
              <p className={rowLabel}>{label}</p>
              <p className={rowValue}>{value}</p>
            </div>

            <div className="flex items-center gap-3">
              <Pencil className={iconBtn} />
              <Trash2 className={iconBtn} />
            </div>
          </div>
        ))}

        <div className="flex justify-center mt-3">
          <button className="flex items-center gap-2 text-[11px] text-cyan-300">
            <Plus className="w-4 h-4" /> Adicionar novo item
          </button>
        </div>
      </section>

      {/* ========================================================== */}
      {/* 9️⃣ RODAPÉ */}
      {/* ========================================================== */}
      <section className={cardBase}>
        <div className="flex items-center justify-between">
          <div>
            <p className="text-[11px] text-neutral-400">
              Última alteração: <span className="text-neutral-200">Hoje, 12:41</span>
            </p>
            <p className="text-[11px] text-neutral-500">Alterado por: Fabio A.</p>
          </div>

          <button
            className="
              px-4 py-2 rounded-lg bg-neutral-900 border border-neutral-700 text-neutral-300
              text-[11px] hover:border-cyan-400 hover:text-cyan-300 transition
            "
          >
            Ver histórico de edições
          </button>
        </div>
      </section>

    </div>
  );
};

export default InformacoesDaEmpresa;
