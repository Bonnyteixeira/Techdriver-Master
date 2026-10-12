import React, { useEffect } from 'react';
import { HashRouter, Routes, Route, useLocation } from 'react-router-dom';
import Header from './components/Header';
import Footer from './components/Footer';
import ScrollToTop from './components/ScrollToTop';
import { ConteudoProvider, useSecao } from './content/conteudo';

// Pages
import Home from './pages/Home';
import Franchise from './pages/Franchise';
import WhiteLabel from './pages/WhiteLabel';
import Solutions from './pages/Solutions';
import Driver from './pages/Driver';
import Contact from './pages/Contact';
import System from './pages/System';
import AllFeatures from './pages/AllFeatures';

const SEO_DA_ROTA: Record<string, Parameters<typeof useSecao>[0]> = {
  '/': 'seo.inicio',
  '/franquias': 'seo.franquias',
  '/white-label': 'seo.white-label',
  '/solucoes': 'seo.solucoes',
  '/sistema': 'seo.sistema',
  '/funcionalidades': 'seo.funcionalidades',
  '/motorista': 'seo.motorista',
  '/contato': 'seo.contato',
};

// Título da aba e descrição para buscadores/compartilhamento (aba SEO do Painel).
const Seo: React.FC = () => {
  const { pathname } = useLocation();
  const seo = useSecao(SEO_DA_ROTA[pathname] ?? 'seo.inicio');
  useEffect(() => {
    document.title = seo.titulo;
    for (const [atributo, nome] of [['name', 'description'], ['property', 'og:description']] as const) {
      let meta = document.head.querySelector<HTMLMetaElement>(`meta[${atributo}="${nome}"]`);
      if (!meta) {
        meta = document.createElement('meta');
        meta.setAttribute(atributo, nome);
        document.head.appendChild(meta);
      }
      meta.content = seo.descricao;
    }
  }, [seo.titulo, seo.descricao]);
  return null;
};

function App() {
  return (
    <ConteudoProvider>
      <HashRouter>
        <div className="antialiased text-slate-100 bg-tec-dark font-sans selection:bg-tec-primary selection:text-white flex flex-col min-h-screen">
          <ScrollToTop />
          <Seo />
          <Header />
          <main className="flex-grow">
            <Routes>
              <Route path="/" element={<Home />} />
              <Route path="/franquias" element={<Franchise />} />
              <Route path="/white-label" element={<WhiteLabel />} />
              <Route path="/solucoes" element={<Solutions />} />
              <Route path="/sistema" element={<System />} />
              <Route path="/funcionalidades" element={<AllFeatures />} />
              <Route path="/motorista" element={<Driver />} />
              <Route path="/contato" element={<Contact />} />
              <Route path="*" element={<Home />} />
            </Routes>
          </main>
          <Footer />
        </div>
      </HashRouter>
    </ConteudoProvider>
  );
}

export default App;
