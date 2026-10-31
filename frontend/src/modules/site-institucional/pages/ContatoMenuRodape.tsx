import React from "react";
import { PaginaDeSecoes } from "../components/PaginaDeSecoes";

const CHAVES = ["global.contato", "global.menu", "global.lojas", "global.rodape", "contato.investidor", "compartilhado.recursos"];

const ContatoMenuRodape: React.FC = () => (
  <PaginaDeSecoes
    titulo="Contato, Menu e Rodapé"
    subtitulo="Dados e blocos que aparecem em várias páginas. Mude aqui uma vez e o site inteiro acompanha ao publicar."
    filtro={(s) => CHAVES.includes(s.chave)}
  />
);

export default ContatoMenuRodape;
