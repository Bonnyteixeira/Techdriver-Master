import React, { useEffect, useState } from "react";
import { listarVeiculos, Veiculo } from "../../../../services/veiculos.service";
import { listarMotoristas, Motorista } from "../../../../services/motoristas.service";
import { categoriasPermitidasVeiculoService, CategoriasPermitidasVeiculo } from "../../../../services/veiculos-mock.service";
import { VeiculosPageHeader, VeiculosTopNav } from "../../components/shared";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";

const CATEGORIAS: { key: keyof Omit<CategoriasPermitidasVeiculo, "veiculoId">; label: string }[] = [
  { key: "economico", label: "Econômico" },
  { key: "executivo", label: "Executivo" },
  { key: "suv", label: "SUV" },
  { key: "taxi", label: "Táxi" },
  { key: "moto", label: "Moto" },
];

const CategoriasPermitidasPage: React.FC = () => {
  const rede = useRedeVisao();
  const [veiculos, setVeiculos] = useState<Veiculo[]>([]);
  const [motoristas, setMotoristas] = useState<Motorista[]>([]);
  const [mapa, setMapa] = useState<Map<string, CategoriasPermitidasVeiculo>>(new Map());
  const [loading, setLoading] = useState(true);
  const [salvando, setSalvando] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    Promise.all([
      listarVeiculos({ tenantId: rede.tenantId, limit: 100 }),
      listarMotoristas({ tenantId: rede.tenantId, limit: 200 }),
      categoriasPermitidasVeiculoService.list(),
    ]).then(([resV, resM, cats]) => {
      setVeiculos(resV.data);
      setMotoristas(resM.data);
      setMapa(new Map(cats.map((c) => [c.veiculoId, c])));
    }).finally(() => setLoading(false));
  }, [rede.tenantId]);

  const nomeMotorista = (motoristaId?: string | null) => motoristas.find((m) => m.id === motoristaId)?.name ?? "—";

  const toggle = async (veiculoId: string, key: keyof Omit<CategoriasPermitidasVeiculo, "veiculoId">, valorAtual: boolean) => {
    setSalvando(veiculoId);
    const atualizado = await categoriasPermitidasVeiculoService.update(veiculoId, { [key]: !valorAtual });
    setMapa((prev) => new Map(prev).set(veiculoId, atualizado));
    setSalvando(null);
  };

  const valor = (veiculoId: string, key: keyof Omit<CategoriasPermitidasVeiculo, "veiculoId">): boolean => {
    const registro = mapa.get(veiculoId);
    return registro ? registro[key] : key === "economico";
  };

  return (
    <div className="space-y-4 p-6 text-white">
      <VeiculosPageHeader title="Categorias Permitidas" subtitle="Visualize rapidamente quais categorias cada veículo pode operar." back />
      <VeiculosTopNav />
      <RedeVisaoBar />

      <div className="overflow-hidden rounded-xl border border-neutral-800 bg-neutral-950">
        <table className="min-w-full text-left text-sm">
          <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
            <tr>
              <th className="px-4 py-3">Placa</th>
              <th className="px-4 py-3">Modelo</th>
              <th className="px-4 py-3">Motorista</th>
              {CATEGORIAS.map((c) => <th key={c.key} className="px-4 py-3 text-center">{c.label}</th>)}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={8} className="px-4 py-10 text-center text-neutral-500">Carregando veículos...</td></tr>
            ) : veiculos.length === 0 ? (
              <tr><td colSpan={8} className="px-4 py-10 text-center text-neutral-400">Nenhum veículo cadastrado.</td></tr>
            ) : veiculos.map((v) => (
              <tr key={v.id} className={`border-b border-neutral-800 transition hover:bg-neutral-900/60 ${salvando === v.id ? "opacity-60" : ""}`}>
                <td className="px-4 py-2.5 align-middle font-semibold text-white">{v.placa}</td>
                <td className="px-4 py-2.5 align-middle text-neutral-300">{v.marca} {v.modelo}</td>
                <td className="px-4 py-2.5 align-middle text-neutral-300">{nomeMotorista(v.motoristaId)}</td>
                {CATEGORIAS.map((c) => (
                  <td key={c.key} className="px-4 py-2.5 text-center align-middle">
                    <input
                      type="checkbox"
                      checked={valor(v.id, c.key)}
                      onChange={() => void toggle(v.id, c.key, valor(v.id, c.key))}
                      disabled={salvando === v.id}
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

export default CategoriasPermitidasPage;
