import { type ClassValue, clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export const fmtBRL = (v: number) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v);

export const fmtNum = (v: number) =>
  new Intl.NumberFormat('pt-BR').format(v);

export const fmtDate = (d: string | Date, opts?: Intl.DateTimeFormatOptions) =>
  new Date(d).toLocaleDateString('pt-BR', opts ?? { dateStyle: 'short' });

export const fmtDateTime = (d: string | Date) =>
  new Date(d).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
