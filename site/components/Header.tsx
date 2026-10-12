import React, { useState, useEffect } from 'react';
import { Menu, X, User } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import Button from './Button';
import Logo from './Logo';
import { NavItem } from '../types';
import { PAINEL_LOGIN_URL } from '../painel';
import { linkInterno, useSecao } from '../content/conteudo';

// Item do menu: página do site (Link) ou endereço externo (<a>).
const ItemMenu: React.FC<{ item: NavItem; className: string; onClick?: () => void }> = ({ item, className, onClick }) =>
  linkInterno(item.href)
    ? <Link to={item.href} onClick={onClick} className={className}>{item.label}</Link>
    : <a href={item.href} target="_blank" rel="noopener noreferrer" onClick={onClick} className={className}>{item.label}</a>;

const Header: React.FC = () => {
  const [isScrolled, setIsScrolled] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const location = useLocation();
  const menu = useSecao('global.menu');
  const navItems: NavItem[] = (menu.itens as { rotulo: string; link: string }[])
    .filter((i) => i.link)
    .map((i) => ({ label: i.rotulo, href: i.link }));

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 50);
    };
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  // Force dark background if not on home page or if scrolled
  const isHome = location.pathname === '/';
  const headerClass = !isHome || isScrolled 
    ? 'bg-black/90 backdrop-blur-md py-4 shadow-xl border-b border-gray-800' 
    : 'bg-transparent py-6';

  return (
    <header 
      className={`fixed top-0 left-0 w-full z-50 transition-all duration-300 ${headerClass}`}
    >
      <div className="container mx-auto px-6 flex items-center justify-between">
        {/* Logo */}
        <Link to="/">
          <Logo />
        </Link>

        {/* Desktop Nav */}
        <nav className="hidden lg:flex items-center gap-6 xl:gap-8">
          {navItems.map((item) => (
            <ItemMenu
              key={item.label}
              item={item}
              className={`whitespace-nowrap font-medium transition-colors text-sm uppercase tracking-wider ${
                location.pathname === item.href
                  ? 'text-tec-primary'
                  : 'text-gray-300 hover:text-tec-primary'
              }`}
            />
          ))}
        </nav>

        {/* CTA */}
        <div className="hidden xl:block">
          <Button href={PAINEL_LOGIN_URL} variant="primary" size="sm" className="bg-tec-primary text-white">
            <User className="w-4 h-4" />
            {menu.botaoCliente}
          </Button>
        </div>

        {/* Mobile Toggle */}
        <button 
          className="lg:hidden text-white"
          onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
        >
          {isMobileMenuOpen ? <X /> : <Menu />}
        </button>
      </div>

      {/* Mobile Menu */}
      {isMobileMenuOpen && (
        <div className="lg:hidden absolute top-full left-0 w-full bg-zinc-900 border-t border-zinc-800 py-6 px-6 flex flex-col gap-4 shadow-2xl">
          {navItems.map((item) => (
            <ItemMenu
              key={item.label}
              item={item}
              onClick={() => setIsMobileMenuOpen(false)}
              className={`py-2 font-medium ${
                location.pathname === item.href
                  ? 'text-tec-primary'
                  : 'text-gray-300 hover:text-tec-primary'
              }`}
            />
          ))}
          <Button href={PAINEL_LOGIN_URL} variant="primary" className="w-full justify-center mt-4">
            {menu.botaoCliente}
          </Button>
        </div>
      )}
    </header>
  );
};

export default Header;
