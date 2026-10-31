import React, { useState } from "react";
import { Bell, Car, Clock, Home, MapPin, Menu, Moon, Search, Sun, User, Wallet } from "lucide-react";
import { textoSobre } from "./cores";

export interface MarcaPrevia {
  appName: string;
  logoUrl: string | null;
  iconUrl: string | null;
  splashUrl: string | null;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  fontFamily: string;
}

type Tela = "abertura" | "inicio" | "icone";
type Tema = "escuro" | "claro";

const TELAS: { id: Tela; rotulo: string }[] = [
  { id: "abertura", rotulo: "Abertura" },
  { id: "inicio", rotulo: "Tela inicial" },
  { id: "icone", rotulo: "Ícone" },
];

/** Logo com fallback (inicial do app) — a prévia nunca mostra imagem quebrada. */
const Logo: React.FC<{ url: string | null; nome: string; cor: string; classe: string }> = ({ url, nome, cor, classe }) => {
  const [falhou, setFalhou] = useState<string | null>(null);
  if (url && falhou !== url) return <img src={url} alt="" onError={() => setFalhou(url)} className={`${classe} object-contain`} />;
  return (
    <span className={`${classe} flex items-center justify-center rounded-2xl font-bold`} style={{ background: cor, color: textoSobre(cor) }}>
      {nome.trim().charAt(0).toUpperCase() || "A"}
    </span>
  );
};

/**
 * Prévia da marca no aplicativo, desenhada só com a identidade do cliente
 * (logo, nome, cores e fonte) — sem arte da rede. Temas escuro e claro, os
 * mesmos que o app oferece. Atualiza a cada mudança, antes de salvar.
 */
export const PreviaApp: React.FC<{ marca: MarcaPrevia }> = ({ marca }) => {
  const [tela, setTela] = useState<Tela>("abertura");
  const [tema, setTema] = useState<Tema>("escuro");
  const { primaryColor: p, secondaryColor: s, accentColor: a } = marca;
  const nome = marca.appName.trim() || "Seu App";
  const escuro = tema === "escuro";
  // Escuro: fundo na cor secundária da marca. Claro: fundo claro com toque da primária.
  const fundo = escuro ? s : "#F5F8FC";
  const texto = escuro ? textoSobre(s) : "#0F172A";
  const sobreP = textoSobre(p);
  const sobreA = textoSobre(a);

  return (
    <div className="flex flex-col items-center gap-3">
      <div role="tablist" aria-label="Tela da prévia" className="flex rounded-xl border border-neutral-800 bg-neutral-950 p-1">
        {TELAS.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={tela === t.id}
            onClick={() => setTela(t.id)}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${tela === t.id ? "bg-[#0055FF] text-white shadow-[0_0_14px_#3C82FF66]" : "text-neutral-400 hover:text-white"}`}
          >
            {t.rotulo}
          </button>
        ))}
      </div>

      <div role="group" aria-label="Tema do app" className="flex rounded-full border border-neutral-800 bg-neutral-950 p-0.5">
        {([["escuro", Moon, "Escuro"], ["claro", Sun, "Claro"]] as const).map(([id, Icone, rotulo]) => (
          <button
            key={id}
            type="button"
            aria-pressed={tema === id}
            onClick={() => setTema(id)}
            className={`flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-semibold transition ${tema === id ? "bg-white text-neutral-900" : "text-neutral-400 hover:text-white"}`}
          >
            <Icone size={12} /> {rotulo}
          </button>
        ))}
      </div>

      {/* Moldura do celular */}
      <div
        className="relative w-[272px] max-w-full rounded-[2.6rem] border border-neutral-700 bg-neutral-950 p-2.5 shadow-[0_40px_80px_-40px_rgba(0,85,255,0.55)]"
        style={{ fontFamily: `"${marca.fontFamily}", Inter, sans-serif` }}
      >
        <span className="absolute left-1/2 top-4 z-20 h-5 w-20 -translate-x-1/2 rounded-full bg-black" aria-hidden="true" />
        <div className="relative h-[540px] overflow-hidden rounded-[2.1rem]" style={{ background: fundo }}>
          {tela === "abertura" && (
            marca.splashUrl ? (
              <SplashImagem url={marca.splashUrl} fallback={<Abertura marca={marca} nome={nome} escuro={escuro} texto={texto} />} />
            ) : (
              <Abertura marca={marca} nome={nome} escuro={escuro} texto={texto} />
            )
          )}

          {tela === "inicio" && (
            <div className="flex h-full flex-col">
              {/* "Mapa" */}
              <div className="relative flex-1 overflow-hidden" style={{ background: escuro ? `linear-gradient(160deg, ${s}, #1b2230)` : "linear-gradient(160deg, #e8eef6, #dfe7f1)" }}>
                <div className="absolute inset-0 opacity-40" style={{ backgroundImage: `linear-gradient(${escuro ? "#ffffff1a" : "#94a3b833"} 1px, transparent 1px), linear-gradient(90deg, ${escuro ? "#ffffff1a" : "#94a3b833"} 1px, transparent 1px)`, backgroundSize: "28px 28px" }} />
                <span className="absolute left-[58%] top-[46%] h-3 w-3 rounded-full" style={{ background: p, boxShadow: `0 0 0 10px ${p}33` }} />
                <span className="absolute left-[30%] top-[32%] flex h-6 w-6 items-center justify-center rounded-full bg-white text-black shadow"><Car size={13} /></span>
                <span className="absolute left-[70%] top-[64%] flex h-6 w-6 items-center justify-center rounded-full bg-white text-black shadow"><Car size={13} /></span>

                <div className="absolute inset-x-3 top-10 flex items-center justify-between rounded-2xl px-3 py-2 shadow-lg" style={{ background: p, color: sobreP }}>
                  <Menu size={16} />
                  <div className="flex items-center gap-1.5">
                    <Logo url={marca.logoUrl} nome={nome} cor={a} classe="h-6 w-6" />
                    <span className="max-w-[120px] truncate text-sm font-bold">{nome}</span>
                  </div>
                  <Bell size={16} />
                </div>
              </div>

              {/* Painel inferior */}
              <div className={`space-y-2.5 rounded-t-3xl px-4 pb-3 pt-4 ${escuro ? "bg-neutral-900 text-white" : "bg-white text-neutral-900"}`}>
                <p className="text-sm font-bold">Para onde vamos?</p>
                <div className={`flex items-center gap-2 rounded-xl px-3 py-2.5 text-xs ${escuro ? "bg-white/10 text-neutral-400" : "bg-neutral-100 text-neutral-500"}`}><Search size={14} /> Buscar destino</div>
                <div className="flex gap-2">
                  {["Casa", "Trabalho"].map((l) => (
                    <span key={l} className={`flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] ${escuro ? "border-white/15" : "border-neutral-200"}`}><MapPin size={11} style={{ color: p }} />{l}</span>
                  ))}
                  <span className="rounded-full px-2.5 py-1 text-[11px] font-bold" style={{ background: a, color: sobreA }}>10% OFF</span>
                </div>
                <button type="button" tabIndex={-1} className="w-full rounded-xl py-2.5 text-sm font-bold" style={{ background: p, color: sobreP }}>Chamar motorista</button>
                <div className={`flex justify-around border-t pt-2 ${escuro ? "border-white/10 text-neutral-500" : "border-neutral-200 text-neutral-400"}`}>
                  {[Home, Clock, Wallet, User].map((Ic, i) => <Ic key={i} size={17} style={i === 0 ? { color: p } : undefined} />)}
                </div>
              </div>
            </div>
          )}

          {tela === "icone" && (
            <div className="relative h-full px-5 pt-16" style={{ background: escuro ? "linear-gradient(160deg, #1e293b, #0f172a 60%, #111827)" : "linear-gradient(160deg, #dbeafe, #eef2f7 55%, #f8fafc)" }}>
              <div className="grid grid-cols-4 gap-x-3 gap-y-5">
                {Array.from({ length: 11 }).map((_, i) => (
                  <div key={i} className="flex flex-col items-center gap-1">
                    <span className={`h-12 w-12 rounded-[14px] ${escuro ? "bg-white/10" : "bg-slate-900/10"}`} />
                    <span className={`h-1.5 w-8 rounded ${escuro ? "bg-white/15" : "bg-slate-900/15"}`} />
                  </div>
                ))}
                <div className="flex flex-col items-center gap-1">
                  <span className="h-12 w-12 overflow-hidden rounded-[14px] shadow-[0_6px_18px_rgba(0,0,0,0.35)] ring-2 ring-white/70">
                    {marca.iconUrl ? (
                      <Logo url={marca.iconUrl} nome={nome} cor={p} classe="h-full w-full" />
                    ) : (
                      <span className="flex h-full w-full items-center justify-center" style={{ background: p }}>
                        <Logo url={marca.logoUrl} nome={nome} cor={p} classe="h-8 w-8" />
                      </span>
                    )}
                  </span>
                  <span className={`max-w-[56px] truncate text-[10px] font-medium ${escuro ? "text-white" : "text-slate-900"}`}>{nome}</span>
                </div>
              </div>
              <p className={`absolute inset-x-0 bottom-6 px-6 text-center text-[11px] ${escuro ? "text-white/60" : "text-slate-600"}`}>
                {marca.iconUrl ? "Ícone enviado" : "Sem ícone enviado: o app usa o logo sobre a cor primária"}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

const Abertura: React.FC<{ marca: MarcaPrevia; nome: string; escuro: boolean; texto: string }> = ({ marca, nome, escuro, texto }) => (
  <div
    className="flex h-full flex-col items-center justify-center gap-4 px-6 text-center"
    style={{ background: escuro ? `radial-gradient(circle at 50% 35%, ${marca.primaryColor}55, ${marca.secondaryColor} 65%)` : `radial-gradient(circle at 50% 35%, ${marca.primaryColor}26, #F5F8FC 65%)` }}
  >
    <Logo url={marca.logoUrl} nome={nome} cor={marca.primaryColor} classe="h-24 w-24" />
    <p className="text-xl font-bold" style={{ color: texto }}>{nome}</p>
    <span className={`mt-6 h-1 w-16 overflow-hidden rounded-full ${escuro ? "bg-white/20" : "bg-slate-900/10"}`}>
      <span className="block h-full w-1/2 animate-pulse rounded-full" style={{ background: marca.accentColor }} />
    </span>
  </div>
);

const SplashImagem: React.FC<{ url: string; fallback: React.ReactNode }> = ({ url, fallback }) => {
  const [falhou, setFalhou] = useState(false);
  if (falhou) return <>{fallback}</>;
  return <img src={url} alt="" onError={() => setFalhou(true)} className="h-full w-full object-cover" />;
};
