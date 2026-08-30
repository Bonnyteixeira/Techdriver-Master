import React, { useEffect, useState } from "react";
import { Save, Palette, AlertTriangle } from "lucide-react";
import { Input } from "../../../components/ui/input";
import { useToast } from "../../../components/ui/toast";
import { brandingService, Branding } from "../../../services/branding.service";

const FONTES_HOMOLOGADAS = ["Inter", "Roboto", "Poppins", "Nunito", "Lato"];

const MinhaMarca: React.FC = () => {
  const { toast } = useToast();
  const [branding, setBranding] = useState<Branding | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [erroCarga, setErroCarga] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [salvo, setSalvo] = useState(false);

  const [appName, setAppName] = useState("");
  const [logoUrl, setLogoUrl] = useState("");
  const [iconUrl, setIconUrl] = useState("");
  const [splashUrl, setSplashUrl] = useState("");
  const [primaryColor, setPrimaryColor] = useState("#0055FF");
  const [secondaryColor, setSecondaryColor] = useState("#111111");
  const [accentColor, setAccentColor] = useState("#FF6600");
  const [fontFamily, setFontFamily] = useState("Inter");

  useEffect(() => {
    brandingService.getOwn()
      .then((b) => {
        setErroCarga(null);
        setBranding(b);
        setAppName(b.appName ?? "");
        setLogoUrl(b.logoUrl ?? "");
        setIconUrl(b.iconUrl ?? "");
        setSplashUrl(b.splashUrl ?? "");
        setPrimaryColor(b.primaryColor);
        setSecondaryColor(b.secondaryColor);
        setAccentColor(b.accentColor ?? "#FF6600");
        setFontFamily(b.fontFamily || "Inter");
      })
      .catch((e: any) => {
        // MM-07 — NÃO tratar falha de carga como "marca não configurada": sem
        // isto o form abriria com os defaults e um Salvar sobrescreveria a
        // marca real. Bloqueia a edição até o carregamento funcionar.
        setErroCarga(e?.response?.data?.message ?? "Não foi possível carregar a identidade visual. Recarregue a página.");
      })
      .finally(() => setCarregando(false));
  }, []);

  const salvar = async () => {
    setSalvando(true);
    try {
      const atualizada = await brandingService.update({
        appName, logoUrl, iconUrl, splashUrl, primaryColor, secondaryColor, accentColor, fontFamily,
      });
      setBranding(atualizada);
      setSalvo(true);
      toast({ variant: "success", title: "Marca salva", description: "A identidade visual da sua operação foi atualizada." });
      setTimeout(() => setSalvo(false), 1800);
    } catch (e: any) {
      toast({
        variant: "destructive",
        title: "Não foi possível salvar",
        description: e?.response?.data?.message ?? "Verifique os campos e tente novamente.",
      });
    } finally {
      setSalvando(false);
    }
  };

  if (carregando) {
    return <div className="p-6 text-sm text-neutral-400">Carregando...</div>;
  }

  if (erroCarga) {
    return (
      <div className="p-6 text-white space-y-4">
        <h1 className="text-2xl font-bold">Minha Marca</h1>
        <div className="flex items-start gap-2.5 rounded-lg border border-red-800/40 bg-red-950/20 p-4 text-sm text-red-300 max-w-xl">
          <AlertTriangle size={18} className="mt-0.5 shrink-0" />
          <div>
            <p className="font-semibold">Não foi possível carregar sua identidade visual.</p>
            <p className="mt-1 text-red-300/80">{erroCarga}</p>
            <button
              onClick={() => { setCarregando(true); setErroCarga(null); window.location.reload(); }}
              className="mt-3 rounded-lg border border-red-800/50 bg-red-900/30 px-3 py-1.5 text-xs font-semibold text-red-200 hover:bg-red-900/50 transition"
            >
              Tentar novamente
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 text-white space-y-6">
      <div className="max-w-2xl space-y-1">
        <h1 className="text-2xl font-bold">Minha Marca</h1>
        <p className="mt-1 text-sm text-neutral-400">Identidade visual da sua operação — nome, logo, cores e tipografia desta franquia.</p>
        {branding?.slug && <p className="text-xs text-neutral-500">Identificador: {branding.slug}</p>}
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <div className="space-y-4 rounded-2xl border border-neutral-800 bg-neutral-900 p-5">
          <p className="text-sm font-semibold text-white">Identidade</p>
          <Input label="Nome do Aplicativo" value={appName} onChange={(e) => setAppName(e.target.value)} />
          <Input label="Logo (URL)" value={logoUrl} onChange={(e) => setLogoUrl(e.target.value)} />
          <Input label="Ícone (URL)" value={iconUrl} onChange={(e) => setIconUrl(e.target.value)} />
          <Input label="Splash Screen (URL)" value={splashUrl} onChange={(e) => setSplashUrl(e.target.value)} />
        </div>

        <div className="space-y-4 rounded-2xl border border-neutral-800 bg-neutral-900 p-5">
          <p className="flex items-center gap-1.5 text-sm font-semibold text-white"><Palette size={15} /> Cores e Tipografia</p>
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Cor Primária" type="color" value={primaryColor} onChange={(e) => setPrimaryColor(e.target.value)} />
            <Input label="Cor Secundária" type="color" value={secondaryColor} onChange={(e) => setSecondaryColor(e.target.value)} />
            <Input label="Cor de Destaque" type="color" value={accentColor} onChange={(e) => setAccentColor(e.target.value)} />
            <div className="w-full">
              <label className="mb-1.5 block text-sm font-medium text-neutral-400">Fonte</label>
              <select
                value={fontFamily}
                onChange={(e) => setFontFamily(e.target.value)}
                className="flex h-9 w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 text-sm text-white outline-none focus:ring-2 focus:ring-blue-600 focus:border-transparent"
              >
                {FONTES_HOMOLOGADAS.map((f) => <option key={f} value={f}>{f}</option>)}
              </select>
            </div>
          </div>

          <div className="rounded-xl border border-neutral-800 bg-neutral-950 p-4">
            <p className="mb-2 text-xs uppercase tracking-[0.15em] text-neutral-500">Pré-visualização</p>
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-lg" style={{ backgroundColor: primaryColor }} />
              <div className="h-10 w-10 rounded-lg" style={{ backgroundColor: secondaryColor }} />
              <div className="h-10 w-10 rounded-lg" style={{ backgroundColor: accentColor }} />
              <span className="text-sm" style={{ fontFamily }}>{appName || "Nome do Aplicativo"}</span>
            </div>
          </div>
        </div>
      </div>

      <button
        onClick={() => void salvar()}
        disabled={salvando}
        className="inline-flex items-center gap-2 rounded-xl bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF] disabled:opacity-50"
      >
        <Save size={15} /> {salvando ? "Salvando..." : salvo ? "Salvo!" : "Salvar Marca"}
      </button>
    </div>
  );
};

export default MinhaMarca;
