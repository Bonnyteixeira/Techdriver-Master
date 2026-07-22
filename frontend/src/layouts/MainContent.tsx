import React from 'react';

interface MainContentProps {
  children?: React.ReactNode;
}

const MainContent: React.FC<MainContentProps> = ({ children }) => {
  return (
    <main
      className="
        flex-1 min-w-0 bg-[#0a0a0a] relative overflow-y-auto custom-scrollbar
        flex flex-col p-12
        pt-28     /* 🔵 espaço para não ficar atrás do Header */
        print:h-auto print:overflow-visible print:p-0
      "
    >

      {/* Background Decor (Subtle dark glow) */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[800px] h-[800px] bg-blue-900/10 rounded-full blur-[100px] pointer-events-none opacity-50 print:hidden"></div>

      {/* 🔵 Renderiza conteúdo das rotas */}
      {children ? (
        <div className="relative z-10 w-full min-w-0 flex flex-col">
          {children}
        </div>
      ) : (
        /* Tela inicial */
        <div className="relative z-10 text-center max-w-2xl mx-auto space-y-6">

          {/* 🔵 INDICADOR TURQUESA PREMIUM */}
          <div className="inline-flex items-center justify-center p-3 rounded-2xl bg-neutral-900/50 border border-neutral-800 mb-4 shadow-sm backdrop-blur-sm">
            <div 
              className="
                h-2 w-2 rounded-full 
                bg-[#00E5FF] 
                shadow-[0_0_12px_#00E5FF,0_0_20px_#00E5FFAA]
                mr-3
              "
            ></div>

            <span className="text-neutral-300 text-xs font-medium tracking-wide uppercase">
              Sistema Operacional
            </span>
          </div>

          <h2 className="text-4xl md:text-5xl font-bold text-white tracking-tight drop-shadow-sm">
            Bem-vindo ao Painel Master
          </h2>
          
          <p className="text-lg text-neutral-400 font-light leading-relaxed">
            A estrutura modular está pronta. Selecione um módulo no menu lateral ou aguarde novas implementações.
          </p>
        </div>
      )}

    </main>
  );
};

export default MainContent;
