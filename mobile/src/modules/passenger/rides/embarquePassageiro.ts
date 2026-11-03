import type { RidePassengerViewDto } from '../services/ride-request.service';

// P0-20 / RN-060 — o que o passageiro mostra ao motorista no embarque. O
// backend só manda o valor até o embarque (depois vem null); aqui só decide se
// o cartão aparece e o que ele mostra.
export function embarqueParaMostrar(view: Pick<RidePassengerViewDto, 'embarque'> | null): { pin: string | null; codigo: string | null } | null {
  const e = view?.embarque;
  if (!e) return null;
  const pin = e.exigePin ? e.pin : null;
  const codigo = e.exigeCodigo ? e.codigo : null;
  return pin || codigo ? { pin, codigo } : null;
}
