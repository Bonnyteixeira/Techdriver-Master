// Gera site/content/padrao.json — o conteúdo padrão de cada seção do site
// institucional, usado pelo site quando a API não responde. A fonte única é
// src/site-content/site-content.secoes.ts; o teste site-content.secoes.spec.ts
// falha se este arquivo ficar desatualizado.
//
// Uso (pasta backend/):  npm run site:padrao
import { writeFileSync } from 'fs';
import { join } from 'path';
import { padraoDoSite } from '../src/site-content/site-content.padrao';

const destino = join(__dirname, '..', '..', 'site', 'content', 'padrao.json');
writeFileSync(destino, `${JSON.stringify(padraoDoSite(), null, 2)}\n`, 'utf8');
// eslint-disable-next-line no-console
console.log(`site/content/padrao.json atualizado (${Object.keys(padraoDoSite()).length} seções).`);
