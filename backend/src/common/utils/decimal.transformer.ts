import { ValueTransformer } from 'typeorm';

// TypeORM/pg devolvem colunas `decimal`/`numeric` como STRING por padrão
// (evita perda de precisão em números muito grandes), mesmo a entity
// tipando o campo como `number` em TypeScript — o compilador não pega isso
// porque a checagem é só em tempo de compilação, não reflete o driver do
// Postgres. Sem esse transformer, qualquer `.toFixed()`/operação aritmética
// no valor lido do banco quebra em runtime (achado real: Painel Master e
// mobile chamavam `distanciaKm.toFixed(1)` direto e explodiam com
// "toFixed is not a function"). Aplicar em toda coluna decimal consumida
// como número no frontend/mobile.
export const decimalTransformer: ValueTransformer = {
  to: (value?: number | null) => value,
  from: (value?: string | null) => (value === null || value === undefined ? value : parseFloat(value)),
};
