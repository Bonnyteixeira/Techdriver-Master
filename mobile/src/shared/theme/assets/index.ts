export { darkAssets } from './darkAssets';
export { lightAssets } from './lightAssets';
export { goldAssets } from './goldAssets';
export type { ThemeAssets } from './darkAssets';

import { darkAssets } from './darkAssets';
import { lightAssets } from './lightAssets';
import { goldAssets } from './goldAssets';

export const themeAssets = {
  dark: darkAssets,
  light: lightAssets,
  gold: goldAssets,
} as const;
