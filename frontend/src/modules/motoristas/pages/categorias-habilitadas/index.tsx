import React, { useEffect, useState } from "react";
import { listarMotoristas, Motorista } from "../../../../services/motoristas.service";
import { categoriasHabilitadasService, CategoriasHabilitadas } from "../../../../services/motoristas-mock.service";
import { MotoristasPageHeader, MotoristasTopNav } from "../../components/shared";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";

const CATEGORIAS: { key: keyof Omit<CategoriasHabilitadas, "motoristaId">; label: string }[] = [
  { key: "moto", label: "Moto" },
  { key: "economico", label: "Econômico" },
  { key: "executivo", label: "Executivo" },
  { key: "suv", label: "SUV" },
  { key: "taxi", label: "Táxi" },
];

const CategoriasHabilitadasPage: React.FC = () => {
  const rede = useRedeVisao();
  const [motoristas, setMotoristas] = useState<Motorista[]>([]);
  const [mapa, setMapa] = useState<Map<string, CategoriasHabilitadas>>(new Map());
  const [loading, setLoading] = useState(true);
  const [salvando, setSalvando] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    Promise.all([
      listarMotoristas({ tenantId: rede.tenantId, limit: 100 }),
      categoriasHabilitadasService.list(rede.tenantId),
    ]).then(([res, cats]) => {
      setMotoristas(res.data);
      setMapa(new Map(cats.map((c) => [c.motoristaId, c])));
    }).finally(() => setLoading(false));
  }, [rede.tenantId]);

  const toggle = async (motoristaId: string, key: keyof Omit<CategoriasHabilitadas, "motoristaId">, valorAtual: boolean) => {
    setSalvando(motoristaId);
    const atualizado = await categoriasHabilitadasService.update(motoristaId, { [key]: !valorAtual });
    setMapa((prev) => new Map(prev).set(motoristaId, atualizado));
    setSalvando(null);
  };

  const valor = (motoristaId: string, key: keyof Omit<CategoriasHabilitadas, "motoristaId">): boolean => {
    const registro = mapa.get(motoristaId);
    return registro ? registro[key] : key === "economico";
  };

  return (
    <div className="space-y-4 p-6 text-white">
      <MotoristasPageHeader title="Categorias Habilitadas" subtitle="Controle quais categorias cada motorista pode operar." back />
      <MotoristasTopNav />
      <RedeVisaoBar />

      <div className="overflow-hidden rounded-xl border border-neutral-800 bg-neutral-950">
        <table className="min-w-full text-left text-sm">
          <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
            <tr>
              <th className="px-4 py-3">Motorista</th>
              {CATEGORIAS.map((c) => <th key={c.key} className="px-4 py-3 text-center">{c.label}</th>)}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={6} className="px-4 py-10 text-center text-neutral-500">Carregando motoristas...</td></tr>
            ) : motoristas.length === 0 ? (
              <tr><td colSpan={6} className="px-4 py-10 text-center text-neutral-400">Nenhum motorista cadastrado.</td></tr>
            ) : motoristas.map((m) => (
              <tr key={m.id} className={`border-b border-neutral-800 transition hover:bg-neutral-900/60 ${salvando === m.id ? "opacity-60" : ""}`}>
                <td className="px-4 py-2.5 align-middle font-semibold text-white">{m.name}</td>
                {CATEGORIAS.map((c) => (
                  <td key={c.key} className="px-4 py-2.5 text-center align-middle">
                    <input
                      type="checkbox"
                      checked={valor(m.id, c.key)}
                      onChange={() => void toggle(m.id, c.key, valor(m.id, c.key))}
                      disabled={salvando === m.id}
                      className="h-4 w-4 rounded border-neutral-700 bg-neutral-800"
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default CategoriasHabilitadasPage;
