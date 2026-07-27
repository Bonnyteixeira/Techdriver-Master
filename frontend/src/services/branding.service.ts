import api from './api';

export interface Branding {
  tenantId: string;
  appName: string | null;
  logoUrl: string | null;
  iconUrl: string | null;
  splashUrl: string | null;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string | null;
  fontFamily: string;
  slug: string;
}

export interface UpdateBrandingPayload {
  appName?: string;
  logoUrl?: string;
  iconUrl?: string;
  splashUrl?: string;
  primaryColor?: string;
  secondaryColor?: string;
  accentColor?: string;
  fontFamily?: string;
}

export const brandingService = {
  async getOwn(): Promise<Branding> {
    const { data } = await api.get('/branding');
    return data.data;
  },

  async update(payload: UpdateBrandingPayload): Promise<Branding> {
    const { data } = await api.patch('/branding', payload);
    return data.data;
  },
};
