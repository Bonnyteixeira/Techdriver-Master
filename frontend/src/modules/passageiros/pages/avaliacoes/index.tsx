import React, { useEffect, useMemo, useState } from "react";
import { Star } from "lucide-react";
import { listarPassageiros } from "../../../../services/passageiros.service";
import { avaliacoesPassageirosService, AvaliacaoRecebida } from "../../../../services/passageiros-mock.service";
import { PassageirosPageHeader, PassageirosTopNav, StatTile } from "../../components/shared";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";

const Avaliacoes: React.FC = () => {
  const rede = useRedeVisao();
  const [avaliacoes, setAvaliacoes] = useState<AvaliacaoRecebida[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    listarPassageiros({ tenantId: rede.tenantId, limit: 6 })
      .then((res) => {
        res.data.forEach((p) => avaliacoesPassageirosService.seedParaPassageiro(p.id, p.name));
        return avaliacoesPassageirosService.list();
      })
      .then(setAvaliacoes)
      .finally(() => setLoading(false));
  }, [rede.tenantId]);

  const stats = useMemo(() => {
    const porNota = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 } as Record<1 | 2 | 3 | 4 | 5, number>;
    avaliacoes.forEach((a) => { porNota[a.nota] += 1; });
    const media = avaliacoes.length > 0 ? avaliacoes.reduce((s, a) => s + a.nota, 0) / avaliacoes.length : 0;
    return { porNota, media, total: avaliacoes.length };
  }, [avaliacoes]);

  return (
    <div className="space-y-4 p-6 text-white">
      <PassageirosPageHeader title="Avaliações" subtitle="Avaliações recebidas dos motoristas sobre os passageiros." back />
      <PassageirosTopNav />
      <RedeVisaoBar />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-7">
        <StatTile icon={<Star size={16} />} label="Avaliação Média" value={stats.media.toFixed(1)} accent="text-yellow-400" />
        <StatTile icon={<Star size={16} />} label="Total de Avaliações" value={stats.total} accent="text-[#0055FF]" />
        {([5, 4, 3, 2, 1] as const).map((n) => (
          <StatTile key={n} icon={<Star size={16} />} label={`${n} Estrela${n > 1 ? "s" : ""}`} value={stats.porNota[n]} accent="text-amber-400" />
        ))}
      </div>

      <div className="overflow-hidden rounded-xl border border-neutral-800 bg-neutral-950">
        <table className="min-w-full text-left text-sm">
          <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
            <tr>
              <th className="px-4 py-3">Passageiro</th>
              <th className="px-4 py-3">Motorista</th>
              <th className="px-4 py-3">Nota</th>
              <th className="px-4 py-3">Comentário</th>
              <th className="px-4 py-3">Data</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={5} className="px-4 py-10 text-center text-neutral-500">Carregando avaliações...</td></tr>
            ) : avaliacoes.length === 0 ? (
              <tr><td colSpan={5} className="px-4 py-10 text-center text-neutral-400">Nenhuma avaliação registrada.</td></tr>
            ) : avaliacoes.map((a) => (
              <tr key={a.id} className="border-b border-neutral-800 transition hover:bg-neutral-900/60">
                <td className="px-4 py-2.5 align-middle font-semibold text-white">{a.passageiroNome}</td>
                <td className="px-4 py-2.5 align-middle text-neutral-300">{a.motoristaNome}</td>
                <td className="px-4 py-2.5 align-middle"><span className="inline-flex items-center gap-1 text-amber-300"><Star size={13} className="fill-amber-400 text-amber-400" /> {a.nota}</span></td>
                <td className="px-4 py-2.5 align-middle max-w-sm truncate text-neutral-400">{a.comentario || "—"}</td>
                <td className="px-4 py-2.5 align-middle text-neutral-500">{new Date(a.data).toLocaleDateString("pt-BR")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default Avaliacoes;
