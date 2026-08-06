import React, { useEffect, useRef } from "react";
import { Autocomplete } from "@react-google-maps/api";
import { MapPin, CheckCircle2, Loader2 } from "lucide-react";
import { SectionCard } from "../../components/shared";
import { coordsForCity, hashSeed } from "../../../../lib/cityCoords";
import { EnderecoState } from "./types";

// Coordenada aproximada e ESTÁVEL para um endereço, sem depender do Google.
// Ancorada no centro da cidade + deslocamento determinístico (mesma seed →
// sempre o mesmo ponto), para que endereços diferentes na mesma cidade não
// caiam exatamente no mesmo ponto (o que zeraria a distância da estimativa).
function coordsAproxEndereco(cidade: string, seed: string): { lat: number; lng: number } {
  const base = coordsForCity(cidade);
  if (!seed) return base;
  const h = hashSeed(seed);
  const spread = 0.05; // ~5km de raio ao redor do centro da cidade
  return {
    lat: base.lat + (((h % 200) / 200 - 0.5) * spread),
    lng: base.lng + ((((h * 7) % 200) / 200 - 0.5) * spread),
  };
}

function parseComponents(
  comps: google.maps.GeocoderAddressComponent[] | undefined,
  location: google.maps.LatLng | null | undefined,
  fallbackNome?: string
): Partial<EnderecoState> {
  const get = (tipo: string) => (comps ?? []).find((c) => c.types.includes(tipo))?.long_name ?? "";
  const rua = get("route");
  const numero = get("street_number");
  const bairro = get("sublocality") || get("sublocality_level_1") || get("neighborhood");
  const cidade = get("administrative_area_level_2") || get("locality");
  const cep = get("postal_code");
  return {
    endereco: rua || fallbackNome || "",
    numero,
    bairro,
    cidade,
    cep,
    lat: location?.lat() ?? null,
    lng: location?.lng() ?? null,
  };
}

function formatarCep(digits: string): string {
  const d = digits.replace(/\D/g, "").slice(0, 8);
  return d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d;
}

export interface EnderecoCardProps {
  titulo: string;
  descricao?: string;
  valor: EnderecoState;
  onChange: (novo: EnderecoState) => void;
  isLoaded: boolean;
}

const EnderecoCard: React.FC<EnderecoCardProps> = ({ titulo, descricao, valor, onChange, isLoaded }) => {
  const autocompleteRef = useRef<google.maps.places.Autocomplete | null>(null);
  const geocoderRef = useRef<google.maps.Geocoder | null>(null);
  const [buscaTexto, setBuscaTexto] = React.useState("");
  const [buscandoCep, setBuscandoCep] = React.useState(false);
  const [cepNaoEncontrado, setCepNaoEncontrado] = React.useState(false);

  // O widget real do Google (`google.maps.places.Autocomplete`, por trás do
  // <Autocomplete> abaixo) injeta o dropdown de sugestões (`.pac-container`)
  // direto em `document.body` — FORA da árvore do React. Ao fechar/sair da
  // tela, o React desmonta o input só dele; o `.pac-container` em si nunca é
  // removido sozinho (limitação conhecida do @react-google-maps/api), e fica
  // órfão na página — aparece como uma linha/caixa fina flutuando por cima
  // de tudo. Sem isso, esse resíduo se acumulava a cada vez que a tela de
  // Nova Solicitação era aberta e fechada.
  useEffect(() => {
    return () => {
      document.querySelectorAll(".pac-container").forEach((el) => el.remove());
    };
  }, []);

  const onPlaceChanged = () => {
    const place = autocompleteRef.current?.getPlace();
    if (!place) return;
    const parsed = parseComponents(place.address_components, place.geometry?.location, place.name);
    onChange({ ...valor, ...parsed } as EnderecoState);
    setBuscaTexto(place.formatted_address ?? parsed.endereco ?? "");
  };

  // ViaCEP é a fonte principal (serviço público brasileiro dedicado a CEP, sem
  // chave/API paga) — mais confiável para isso do que o Geocoding do Google,
  // que exige uma API separada habilitada no projeto (diferente da API de
  // Places usada no campo "Buscar Endereço" acima) e pode não estar ativa.
  const buscarPorCep = async (cepDigits: string) => {
    if (cepDigits.length !== 8) return;
    setBuscandoCep(true);
    setCepNaoEncontrado(false);
    try {
      const res = await fetch(`https://viacep.com.br/ws/${cepDigits}/json/`);
      const data = await res.json();
      if (data.erro) {
        setCepNaoEncontrado(true);
        return;
      }
      // Coordenadas aproximadas do centro da cidade — garante lat/lng mesmo sem
      // a chave do Google Maps, o que destrava o despacho ("Buscar Motoristas").
      // Quando o Geocoding do Google estiver disponível, é refinado logo abaixo.
      const aprox = coordsAproxEndereco(data.localidade, cepDigits);
      const novoEndereco: EnderecoState = {
        ...valor,
        cep: formatarCep(cepDigits),
        endereco: data.logradouro || valor.endereco,
        bairro: data.bairro || valor.bairro,
        cidade: data.localidade || valor.cidade,
        lat: aprox.lat,
        lng: aprox.lng,
      };
      onChange(novoEndereco);
      setBuscaTexto([data.logradouro, data.bairro, data.localidade, data.uf].filter(Boolean).join(", "));

      // Coordenadas (lat/lng) exatas em segundo plano via Google, se disponível —
      // não bloqueia nem exibe erro caso falhe, pois já há coordenadas aproximadas.
      if (isLoaded && data.logradouro) {
        if (!geocoderRef.current) geocoderRef.current = new google.maps.Geocoder();
        geocoderRef.current.geocode(
          { address: `${data.logradouro}, ${data.localidade} - ${data.uf}, Brasil` },
          (results, status) => {
            if (status === "OK" && results && results[0]?.geometry?.location) {
              onChange({ ...novoEndereco, lat: results[0].geometry.location.lat(), lng: results[0].geometry.location.lng() });
            }
          }
        );
      }
    } catch {
      setCepNaoEncontrado(true);
    } finally {
      setBuscandoCep(false);
    }
  };

  return (
    <SectionCard title={titulo} description={descricao}>
      <div className="space-y-3">
        <div className="space-y-1">
          <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Buscar Endereço</label>
          <div className="relative">
            <MapPin className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-500" />
            {isLoaded ? (
              <Autocomplete
                onLoad={(a) => { autocompleteRef.current = a; }}
                onPlaceChanged={onPlaceChanged}
                options={{ componentRestrictions: { country: "br" } }}
              >
                <input
                  value={buscaTexto}
                  onChange={(e) => setBuscaTexto(e.target.value)}
                  placeholder="Digite o endereço..."
                  className="w-full rounded-lg border border-neutral-700 bg-neutral-800 py-2.5 pl-9 pr-9 text-sm text-white outline-none focus:border-blue-500"
                />
              </Autocomplete>
            ) : (
              <input disabled placeholder="Carregando Google Maps..." className="w-full rounded-lg border border-neutral-700 bg-neutral-800 py-2.5 pl-9 pr-9 text-sm text-neutral-500 outline-none" />
            )}
            {valor.lat != null && <CheckCircle2 size={15} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-emerald-400" />}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
          <div className="space-y-1">
            <label className="text-[10px] uppercase tracking-[0.15em] text-neutral-500">CEP</label>
            <div className="relative">
              <input
                value={valor.cep}
                onChange={(e) => {
                  const formatado = formatarCep(e.target.value);
                  onChange({ ...valor, cep: formatado });
                  setCepNaoEncontrado(false);
                  const digits = formatado.replace(/\D/g, "");
                  if (digits.length === 8) buscarPorCep(digits);
                }}
                onBlur={(e) => {
                  const digits = e.target.value.replace(/\D/g, "");
                  if (digits.length === 8) buscarPorCep(digits);
                }}
                placeholder="00000-000"
                className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-2.5 py-2 pr-7 text-xs text-white outline-none focus:border-blue-500"
              />
              {buscandoCep && <Loader2 size={12} className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 animate-spin text-neutral-500" />}
            </div>
            {cepNaoEncontrado && <p className="text-[10px] text-amber-400">CEP não encontrado — preencha o endereço manualmente.</p>}
          </div>
          <div className="space-y-1 sm:col-span-2">
            <label className="text-[10px] uppercase tracking-[0.15em] text-neutral-500">Endereço</label>
            <input value={valor.endereco} onChange={(e) => onChange({ ...valor, endereco: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-2.5 py-2 text-xs text-white outline-none focus:border-blue-500" />
          </div>
          <div className="space-y-1">
            <label className="text-[10px] uppercase tracking-[0.15em] text-neutral-500">Número</label>
            <input value={valor.numero} onChange={(e) => onChange({ ...valor, numero: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-2.5 py-2 text-xs text-white outline-none focus:border-blue-500" />
          </div>
          <div className="space-y-1">
            <label className="text-[10px] uppercase tracking-[0.15em] text-neutral-500">Complemento</label>
            <input value={valor.complemento} onChange={(e) => onChange({ ...valor, complemento: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-2.5 py-2 text-xs text-white outline-none focus:border-blue-500" />
          </div>
          <div className="space-y-1">
            <label className="text-[10px] uppercase tracking-[0.15em] text-neutral-500">Bairro</label>
            <input value={valor.bairro} onChange={(e) => onChange({ ...valor, bairro: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-2.5 py-2 text-xs text-white outline-none focus:border-blue-500" />
          </div>
          <div className="space-y-1">
            <label className="text-[10px] uppercase tracking-[0.15em] text-neutral-500">Cidade</label>
            <input
              value={valor.cidade}
              onChange={(e) => {
                const cidade = e.target.value;
                // Sem CEP/Google, ainda garante coordenadas aproximadas pela cidade
                // digitada, mantendo o despacho ("Buscar Motoristas") e a estimativa
                // habilitados. Usa o próprio endereço como seed para não colidir com
                // a origem/destino na mesma cidade.
                const aprox = valor.lat == null ? coordsAproxEndereco(cidade, valor.endereco || valor.cep || cidade) : null;
                onChange({ ...valor, cidade, ...(aprox ? { lat: aprox.lat, lng: aprox.lng } : {}) });
              }}
              className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-2.5 py-2 text-xs text-white outline-none focus:border-blue-500"
            />
          </div>
        </div>
      </div>
    </SectionCard>
  );
};

export default EnderecoCard;
