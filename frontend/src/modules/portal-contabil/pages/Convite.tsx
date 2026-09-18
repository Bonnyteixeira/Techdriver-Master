import React, { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { portalContabilService } from "../../../services/portal-contabil.service";
import { usePortal } from "../PortalContext";
import { Card, ErrorBox, Loading, PageTitle } from "../ui";

// GATE 7.3 (R-4/R-5) — o CONTADOR chega aqui pelo link do convite
// (/portal-contabil/convite?token=…), confere e aceita.
const Convite: React.FC = () => {
  const [params] = useSearchParams();
  const token = params.get("token") ?? "";
  const navigate = useNavigate();
  const { recarregar } = usePortal();
  const [preview, setPreview] = useState<{ franquia: string | null; cidade: string | null; cnpj: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [aceitando, setAceitando] = useState(false);

  useEffect(() => {
    if (!token) { setErro("Link de convite inválido — token ausente."); setLoading(false); return; }
    portalContabilService.previewConvite(token)
      .then(setPreview)
      .catch((e) => setErro(e?.response?.data?.message ?? "Convite não encontrado, expirado ou já utilizado."))
      .finally(() => setLoading(false));
  }, [token]);

  const aceitar = async () => {
    setAceitando(true); setErro(null);
    try {
      const r = await portalContabilService.aceitarConvite(token);
      recarregar();
      navigate(`/portal-contabil/financeiro`, { replace: true });
      void r;
    } catch (e) {
      setErro((e as { response?: { data?: { message?: string } } })?.response?.data?.message ?? "Falha ao aceitar o convite.");
      setAceitando(false);
    }
  };

  return (
    <>
      <PageTitle title="Convite" subtitle="Um escritório de contabilidade foi convidado a atender esta franquia." />
      {loading && <Loading />}
      {erro && <ErrorBox>{erro}</ErrorBox>}
      {!loading && preview && (
        <Card className="max-w-lg" accent="#3C82FF">
          <p className="text-sm text-neutral-400">Franquia</p>
          <p className="text-lg font-semibold text-white">{preview.franquia ?? "—"}</p>
          <p className="text-xs text-neutral-500">{preview.cidade ?? ""}</p>
          <p className="mt-3 text-sm text-neutral-400">CNPJ do escritório</p>
          <p className="font-mono text-sm text-neutral-200">{preview.cnpj}</p>
          <button onClick={aceitar} disabled={aceitando}
            className="mt-5 w-full rounded-lg bg-blue-600 py-2.5 text-sm font-semibold text-white hover:bg-blue-500 disabled:opacity-40">
            {aceitando ? "Aceitando…" : "Aceitar convite e atender esta franquia"}
          </button>
          <p className="mt-2 text-[11px] text-neutral-600">Ao aceitar, o seu login passa a acessar os dados oficiais autorizados desta franquia.</p>
        </Card>
      )}
    </>
  );
};

export default Convite;
