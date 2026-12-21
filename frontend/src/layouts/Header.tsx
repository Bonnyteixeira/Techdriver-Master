import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import NotificacoesPainel from '../components/NotificacoesPainel';
import { getFormattedDateTime } from '../utils/dateUtils';
import { LogOut, ChevronDown, Sun, Moon, Palette, Camera, ImagePlus, Trash2, Loader2, Mail } from 'lucide-react';
import { useTheme } from '../contexts/ThemeContext';
import { useAuth } from '../contexts/AuthContext';
import { baixarMeuAvatar, enviarMeuAvatar, removerMeuAvatar } from '../services/users.service';

const ROLE_LABEL: Record<string, string> = {
  MASTER_ADMIN: 'Administrador Master',
  SUPER_ADMIN: 'Super Administrador',
  FINANCIAL_ADMIN: 'Administrador Financeiro',
  SUPPORT_ADMIN: 'Administrador de Suporte',
  AUDITOR_ADMIN: 'Auditor',
  TENANT_ADMIN: 'Administrador da Franquia',
  MANAGER: 'Gerente',
  FRANCHISEE: 'Franqueado',
  DRIVER: 'Motorista',
  PASSENGER: 'Passageiro',
};

const ACCENT = '#0055FF';
const TIPOS_FOTO = ['image/png', 'image/jpeg', 'image/webp'];
const FOTO_MAX_ORIGINAL = 10 * 1024 * 1024; // antes do recorte; o envio sai bem menor
const FOTO_LADO = 256;

const iniciais = (nome?: string | null) => {
  const partes = (nome ?? '').trim().split(/\s+/).filter(Boolean);
  if (!partes.length) return '?';
  const [primeira, ...resto] = partes;
  return (primeira[0] + (resto.length ? resto[resto.length - 1][0] : '')).toUpperCase();
};

// Recorta no centro em quadrado e reduz para FOTO_LADO px — a foto aparece
// sempre num círculo pequeno, então enviar o original seria só peso.
function prepararFoto(arquivo: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(arquivo);
    const img = new Image();
    img.onload = () => {
      const lado = Math.min(img.naturalWidth, img.naturalHeight);
      const canvas = document.createElement('canvas');
      canvas.width = FOTO_LADO;
      canvas.height = FOTO_LADO;
      const ctx = canvas.getContext('2d');
      if (!ctx) { URL.revokeObjectURL(url); reject(new Error('Navegador sem suporte a imagem.')); return; }
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, (img.naturalWidth - lado) / 2, (img.naturalHeight - lado) / 2, lado, lado, 0, 0, FOTO_LADO, FOTO_LADO);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL('image/jpeg', 0.9));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Não foi possível ler esta imagem.')); };
    img.src = url;
  });
}

interface AvatarProps {
  nome?: string | null;
  versao?: string | null;
  tamanho: number;
  className?: string;
}

// A foto vem pelo cliente da API (não por <img src> direto): o access token
// dura 15 min e só o interceptor do axios renova a sessão — um <img> com o
// token vencido recebia 401 e a foto sumia. Uma busca por versão, dividida
// entre o avatar do cabeçalho e o do menu.
const fotosPorVersao = new Map<string, Promise<string>>();
function carregarFoto(versao: string): Promise<string> {
  let p = fotosPorVersao.get(versao);
  if (!p) {
    p = baixarMeuAvatar(versao).then((blob) => URL.createObjectURL(blob));
    p.catch(() => fotosPorVersao.delete(versao)); // falha não fica em cache: tenta de novo na próxima
    fotosPorVersao.set(versao, p);
  }
  return p;
}

const Avatar: React.FC<AvatarProps> = ({ nome, versao, tamanho, className = '' }) => {
  // A foto fica guardada junto com a versão a que pertence: trocou a versão,
  // a anterior deixa de valer no mesmo render (sem setState síncrono no effect).
  const [foto, setFoto] = useState<{ versao: string; url: string | null } | null>(null);
  useEffect(() => {
    if (!versao) return;
    let vivo = true;
    carregarFoto(versao).then((url) => { if (vivo) setFoto({ versao, url }); }).catch(() => undefined);
    return () => { vivo = false; };
  }, [versao]);
  const src = versao && foto?.versao === versao ? foto.url : null;
  const setSrc = (url: string | null) => setFoto(versao ? { versao, url } : null);
  const mostrarFoto = !!src;
  return (
    <div
      className={`relative shrink-0 overflow-hidden rounded-full flex items-center justify-center font-bold text-white select-none ${className}`}
      style={{
        width: tamanho, height: tamanho, fontSize: Math.round(tamanho * 0.38),
        background: mostrarFoto ? undefined : `linear-gradient(135deg, ${ACCENT} 0%, #3C82FF 55%, #00C2FF 100%)`,
      }}
    >
      {mostrarFoto
        ? <img src={src!} alt={nome ?? 'Foto de perfil'} className="h-full w-full object-cover" onError={() => setSrc(null)} />
        : iniciais(nome)}
    </div>
  );
};

const Header: React.FC = () => {
  const [currentDateTime, setCurrentDateTime] = useState<string>(getFormattedDateTime);
  const [menuAberto, setMenuAberto] = useState(false);
  const [enviandoFoto, setEnviandoFoto] = useState(false);
  const [erroFoto, setErroFoto] = useState<string | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const inputFotoRef = useRef<HTMLInputElement>(null);
  const { theme, toggleTheme } = useTheme();
  const { user, logout, atualizarUsuario } = useAuth();
  const navigate = useNavigate();

  const nome = user?.name ?? 'Usuário';
  const cargo = ROLE_LABEL[user?.role ?? ''] ?? user?.role ?? '—';
  const versaoFoto = user?.avatarAtualizadoEm ?? null;

  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentDateTime(getFormattedDateTime());
    }, 1000);

    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!menuAberto) return; // o erro da foto é limpo ao reabrir o menu (botão do card)
    const aoClicarFora = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuAberto(false);
    };
    const aoTeclar = (e: KeyboardEvent) => { if (e.key === 'Escape') setMenuAberto(false); };
    document.addEventListener('mousedown', aoClicarFora);
    document.addEventListener('keydown', aoTeclar);
    return () => {
      document.removeEventListener('mousedown', aoClicarFora);
      document.removeEventListener('keydown', aoTeclar);
    };
  }, [menuAberto]);

  const sair = async () => {
    setMenuAberto(false);
    await logout();
    navigate('/login', { replace: true });
  };

  const escolherFoto = () => { setErroFoto(null); inputFotoRef.current?.click(); };

  const aoSelecionarFoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const arquivo = e.target.files?.[0];
    e.target.value = ''; // permite escolher o mesmo arquivo de novo
    if (!arquivo) return;
    if (!TIPOS_FOTO.includes(arquivo.type)) { setErroFoto('Use uma imagem PNG, JPG ou WEBP.'); return; }
    if (arquivo.size > FOTO_MAX_ORIGINAL) { setErroFoto('Imagem muito grande (máx. 10 MB).'); return; }
    setEnviandoFoto(true);
    setErroFoto(null);
    try {
      const dataUrl = await prepararFoto(arquivo);
      const r = await enviarMeuAvatar(dataUrl, arquivo.name);
      atualizarUsuario({ avatarAtualizadoEm: r.avatarAtualizadoEm });
    } catch (err: any) {
      setErroFoto(err?.response?.data?.message ?? err?.message ?? 'Não foi possível enviar a foto.');
    } finally {
      setEnviandoFoto(false);
    }
  };

  const removerFoto = async () => {
    setEnviandoFoto(true);
    setErroFoto(null);
    try {
      await removerMeuAvatar();
      atualizarUsuario({ avatarAtualizadoEm: null });
    } catch (err: any) {
      setErroFoto(err?.response?.data?.message ?? 'Não foi possível remover a foto.');
    } finally {
      setEnviandoFoto(false);
    }
  };

  const itemMenu = 'flex items-center gap-2.5 w-full px-3 py-2 rounded-lg text-sm font-medium text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-white/5 transition-colors disabled:opacity-50 disabled:pointer-events-none';

  return (
    <header
      className="
        h-20 bg-neutral-200 dark:bg-neutral-950 flex items-center justify-between px-8
        relative z-40 shadow-sm transition-colors duration-300
        print:hidden
      "
    >

      {/* Left Side (Empty for balance) */}
      <div className="flex-1"></div>

      {/* Center - Date & Time */}
      <div className="absolute left-1/2 top-1/2 transform -translate-x-1/2 -translate-y-1/2">
        <div className="text-[#0055FF] text-sm md:text-base font-semibold tracking-wide cursor-default select-none">
          {currentDateTime || "Carregando..."}
        </div>
      </div>

      {/* Right Side - User Profile */}
      <div className="flex-1 flex justify-end items-center gap-4">

        {/* Avisos do usuário (ex.: novo cadastro de motorista para análise) */}
        <NotificacoesPainel />

        {/* Alternar tema */}
        <button
          onClick={toggleTheme}
          title={theme === "light" ? "Ativar tema escuro" : "Ativar tema claro"}
          className="
            h-10 w-10 flex items-center justify-center rounded-xl
            text-[#0055FF] bg-white/40 hover:bg-white/70
            dark:bg-white/5 dark:hover:bg-white/10
            border border-transparent hover:border-neutral-300 dark:hover:border-neutral-700
            transition-all duration-300
          "
        >
          {theme === "light" ? <Moon size={18} /> : <Sun size={18} />}
        </button>

        <div ref={menuRef} className="relative">
          {/* Card do usuário logado */}
          <button
            onClick={() => { setErroFoto(null); setMenuAberto((v) => !v); }}
            aria-haspopup="menu"
            aria-expanded={menuAberto}
            className={`
              group flex items-center gap-3 py-1.5 pl-1.5 pr-3 rounded-2xl cursor-pointer
              bg-white/60 dark:bg-white/[0.04] border transition-all duration-300
              ${menuAberto
                ? 'border-[#0055FF]/40 shadow-[0_6px_20px_-8px_rgba(0,85,255,0.45)]'
                : 'border-white/70 dark:border-neutral-800 hover:border-[#0055FF]/30 hover:shadow-[0_6px_20px_-10px_rgba(0,85,255,0.4)]'}
            `}
          >
            <div className="relative shrink-0">
              <div className="rounded-full p-[2px] bg-gradient-to-br from-[#0055FF] via-[#3C82FF] to-[#00C2FF]">
                <Avatar nome={nome} versao={versaoFoto} tamanho={36} className="ring-2 ring-white dark:ring-neutral-950" />
              </div>
              <span className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full bg-emerald-500 border-2 border-white dark:border-neutral-950" title="Online" />
            </div>

            <div className="hidden md:flex flex-col items-start leading-tight">
              <span className="text-[13px] font-semibold text-neutral-900 dark:text-white max-w-[160px] truncate">{nome}</span>
              <span className="text-[11px] font-medium text-[#0055FF] dark:text-[#5B9BFF] max-w-[160px] truncate">{cargo}</span>
            </div>

            <ChevronDown size={15} className={`text-neutral-500 group-hover:text-[#0055FF] shrink-0 transition-transform duration-300 ${menuAberto ? 'rotate-180 text-[#0055FF]' : ''}`} />
          </button>

          <input ref={inputFotoRef} type="file" accept={TIPOS_FOTO.join(',')} className="hidden" onChange={(e) => void aoSelecionarFoto(e)} />

          {/* Dropdown */}
          {menuAberto && (
            <div
              role="menu"
              className="absolute right-0 top-full mt-2.5 w-80 bg-white dark:bg-neutral-900 rounded-2xl shadow-[0_18px_50px_-12px_rgba(0,0,0,0.35)] border border-neutral-200/80 dark:border-neutral-800 z-50 overflow-hidden"
            >
              {/* Capa + perfil */}
              <div className="relative">
                <div className="h-16 bg-gradient-to-r from-[#0055FF] via-[#3C82FF] to-[#00C2FF]" />
                <div className="px-5 pb-4 -mt-9 flex flex-col items-center text-center">
                  <div className="relative">
                    <div className="rounded-full p-[3px] bg-white dark:bg-neutral-900 shadow-lg">
                      <Avatar nome={nome} versao={versaoFoto} tamanho={72} />
                    </div>
                    <button
                      onClick={escolherFoto}
                      disabled={enviandoFoto}
                      title={versaoFoto ? 'Alterar foto' : 'Adicionar foto'}
                      className="absolute bottom-0 right-0 h-7 w-7 rounded-full flex items-center justify-center text-white bg-[#0055FF] hover:bg-[#0047D6] border-2 border-white dark:border-neutral-900 shadow-md transition-colors disabled:opacity-70"
                    >
                      {enviandoFoto ? <Loader2 size={13} className="animate-spin" /> : <Camera size={13} />}
                    </button>
                  </div>

                  <h4 className="mt-3 text-[15px] font-semibold text-neutral-900 dark:text-white max-w-full truncate">{nome}</h4>
                  <p className="mt-0.5 flex items-center gap-1 text-xs text-neutral-500 dark:text-neutral-400 max-w-full">
                    <Mail size={12} className="shrink-0" />
                    <span className="truncate">{user?.email ?? '—'}</span>
                  </p>
                  <span className="mt-2.5 inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-semibold text-[#0055FF] dark:text-[#5B9BFF] bg-[#0055FF]/10 border border-[#0055FF]/20">
                    {cargo}
                  </span>

                  {erroFoto && (
                    <p role="alert" className="mt-3 w-full rounded-lg px-3 py-2 text-xs text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/20">
                      {erroFoto}
                    </p>
                  )}
                </div>
              </div>

              {/* Foto de perfil */}
              <div className="p-1.5 border-t border-neutral-100 dark:border-neutral-800">
                <button onClick={escolherFoto} disabled={enviandoFoto} className={itemMenu}>
                  <ImagePlus size={16} className="text-[#0055FF]" />
                  <span>{versaoFoto ? 'Alterar foto de perfil' : 'Adicionar foto de perfil'}</span>
                </button>
                {versaoFoto && (
                  <button onClick={() => void removerFoto()} disabled={enviandoFoto} className={itemMenu}>
                    <Trash2 size={16} className="text-neutral-400" />
                    <span>Remover foto</span>
                  </button>
                )}
              </div>

              {/* Minha Marca — identidade visual da própria operação, exclusiva de White Label; Matriz não tem tenant próprio */}
              {user?.tenantId && user?.tenantType === "WHITE_LABEL" && (
                <div className="p-1.5 border-t border-neutral-100 dark:border-neutral-800">
                  <button onClick={() => { setMenuAberto(false); navigate('/minha-marca'); }} className={itemMenu}>
                    <Palette size={16} className="text-[#0055FF]" />
                    <span>Minha Marca</span>
                  </button>
                </div>
              )}

              {/* Encerrar Sessão */}
              <div className="p-1.5 border-t border-neutral-100 dark:border-neutral-800">
                <button
                  onClick={() => void sair()}
                  className="flex items-center gap-2.5 w-full px-3 py-2 rounded-lg text-sm font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/10 transition-colors"
                >
                  <LogOut size={16} />
                  <span>Encerrar Sessão</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};

export default Header;
