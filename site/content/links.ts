import { useNavigate } from 'react-router-dom';
import { linkAncora, linkInterno, rolarPara } from './conteudo';

/** Botão com destino configurado no Painel: página do site, âncora da página ou endereço externo. */
export function useIrPara() {
  const navigate = useNavigate();
  return (link: string) => {
    if (!link) return;
    if (linkInterno(link)) navigate(link);
    else if (linkAncora(link)) rolarPara(link);
    else window.open(link, link.startsWith('http') ? '_blank' : '_self', 'noopener,noreferrer');
  };
}
