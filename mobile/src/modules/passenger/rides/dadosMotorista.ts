// F5-01 — dados do motorista na corrida aceita. O DTO já trazia a foto do
// motorista e a marca do veículo, mas a tela mostrava só a inicial e
// "modelo · cor · placa". Lógica pura (jest-expo).

interface VeiculoResumo {
  marca?: string | null;
  modelo?: string | null;
  cor?: string | null;
  placa?: string | null;
}

export function descricaoVeiculo(v: VeiculoResumo | null | undefined): string | null {
  if (!v) return null;
  const nome = [v.marca, v.modelo].map((x) => x?.trim()).filter(Boolean).join(' ');
  const partes = [nome, v.cor?.trim(), v.placa?.trim().toUpperCase()].filter(Boolean);
  return partes.length ? partes.join(' · ') : null;
}

/** Modelo + cor, sem a placa (a placa tem destaque próprio no card). */
export function modeloECorDoVeiculo(v: VeiculoResumo | null | undefined): string | null {
  if (!v) return null;
  const nome = [v.marca, v.modelo].map((x) => x?.trim()).filter(Boolean).join(' ');
  const partes = [nome, v.cor?.trim()].filter(Boolean);
  return partes.length ? partes.join(' · ') : null;
}

export function fotoDoMotorista(url: string | null | undefined): string | null {
  const u = url?.trim();
  return u && /^https?:\/\//i.test(u) ? u : null;
}
