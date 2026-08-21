import { api } from '@core/api/axios';
import { Endpoints } from '@core/api/endpoints';
import { ThemeMode } from './themes/types';

// Espelha @core/localization/language.service.ts — mesmo padrão de
// self-service PATCH usado pela Central de Idiomas, aqui pra Central de
// Aparência (BR-THEME-005).
export const themeService = {
  async updateMyTheme(theme: ThemeMode): Promise<void> {
    await api.patch(Endpoints.USER_THEME, { theme });
  },
};
