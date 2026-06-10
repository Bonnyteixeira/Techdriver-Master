import React, { useState } from "react";
import { HardDrive, RefreshCw, Clock, Upload, CheckCircle, AlertTriangle } from "lucide-react";

const backupsMock = [
  { id: "BKP-001", tipo: "AUTOMÁTICO", data: "2026-06-07 03:00:00", tamanho: "2.4 GB", status: "CONCLUÍDO" },
  { id: "BKP-002", tipo: "AUTOMÁTICO", data: "2026-06-06 03:00:00", tamanho: "2.3 GB", status: "CONCLUÍDO" },
  { id: "BKP-003", tipo: "MANUAL", data: "2026-06-05 14:32:11", tamanho: "2.3 GB", status: "CONCLUÍDO" },
  { id: "BKP-004", tipo: "AUTOMÁTICO", data: "2026-06-05 03:00:00", tamanho: "2.2 GB", status: "CONCLUÍDO" },
  { id: "BKP-005", tipo: "AUTOMÁTICO", data: "2026-06-04 03:00:00", tamanho: "2.2 GB", status: "FALHA" },
  { id: "BKP-006", tipo: "MANUAL", data: "2026-06-01 09:15:44", tamanho: "2.1 GB", status: "CONCLUÍDO" },
];

const BackupRecuperacao: React.FC = () => {
  const [backupManualRodando, setBackupManualRodando] = useState(false);
  const [backupConcluido, setBackupConcluido] = useState(false);
  const [recuperando, setRecuperando] = useState<string | null>(null);
  const [recuperacaoConcluida, setRecuperacaoConcluida] = useState(false);
  const [autoBackup, setAutoBackup] = useState({
    ativo: true,
    horario: "03:00",
    retencaoDias: 30,
  });

  const iniciarBackupManual = () => {
    setBackupManualRodando(true);
    setBackupConcluido(false);
    setTimeout(() => {
      setBackupManualRodando(false);
      setBackupConcluido(true);
    }, 3000);
  };

  const iniciarRecuperacao = (id: string) => {
    setRecuperando(id);
    setRecuperacaoConcluida(false);
    setTimeout(() => {
      setRecuperando(null);
      setRecuperacaoConcluida(true);
    }, 4000);
  };

  return (
    <div className="flex flex-col gap-8">
      <div>
        <h2 className="text-2xl font-bold text-white">Backup e Recuperação</h2>
        <p className="text-neutral-400 text-sm mt-1">
          Gerencie backups automáticos e manuais da plataforma. Backups seguem periodicidade
          diária, semanal e mensal (RN-042).
        </p>
      </div>

      {/* Cards de status */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-5">
          <p className="text-xs text-neutral-400 uppercase tracking-wide mb-1">Último Backup</p>
          <p className="text-lg font-bold text-emerald-400">Hoje, 03:00</p>
          <p className="text-xs text-neutral-500 mt-1">Automático — 2.4 GB</p>
        </div>
        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-5">
          <p className="text-xs text-neutral-400 uppercase tracking-wide mb-1">Backups no Mês</p>
          <p className="text-lg font-bold text-sky-400">7 backups</p>
          <p className="text-xs text-neutral-500 mt-1">6 automáticos + 1 manual</p>
        </div>
        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-5">
          <p className="text-xs text-neutral-400 uppercase tracking-wide mb-1">Armazenamento Usado</p>
          <p className="text-lg font-bold text-amber-400">16.8 GB</p>
          <p className="text-xs text-neutral-500 mt-1">de 100 GB disponíveis</p>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {/* Backup Manual */}
        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-6 flex flex-col gap-4">
          <div className="flex items-center gap-3">
            <HardDrive size={20} className="text-[#0055FF]" />
            <h3 className="text-base font-semibold text-white">Backup Manual</h3>
          </div>
          <p className="text-neutral-400 text-sm">
            Gera um snapshot completo da base de dados imediatamente. Útil antes de grandes
            atualizações ou operações críticas.
          </p>

          {backupConcluido && (
            <div className="flex items-center gap-2 p-3 bg-emerald-900/30 border border-emerald-800/50 rounded-xl">
              <CheckCircle size={16} className="text-emerald-400" />
              <p className="text-emerald-300 text-sm">Backup concluído com sucesso!</p>
            </div>
          )}

          <button
            onClick={iniciarBackupManual}
            disabled={backupManualRodando}
            className="flex items-center gap-2 w-fit px-5 py-2.5 rounded-xl text-sm font-semibold bg-[#0055FF] text-white border border-[#0047DD] hover:bg-[#1A6BFF] disabled:opacity-60 disabled:cursor-not-allowed transition-all"
          >
            {backupManualRodando ? (
              <>
                <RefreshCw size={16} className="animate-spin" />
                Gerando backup...
              </>
            ) : (
              <>
                <HardDrive size={16} />
                Iniciar Backup Manual
              </>
            )}
          </button>
        </div>

        {/* Backup Automático */}
        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-6 flex flex-col gap-4">
          <div className="flex items-center gap-3">
            <Clock size={20} className="text-emerald-400" />
            <h3 className="text-base font-semibold text-white">Backup Automático</h3>
          </div>

          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="text-sm text-neutral-300">Backup automático diário</span>
              <button
                onClick={() => setAutoBackup((p) => ({ ...p, ativo: !p.ativo }))}
                className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                  autoBackup.ativo ? "bg-[#0055FF]" : "bg-neutral-700"
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                    autoBackup.ativo ? "translate-x-6" : "translate-x-1"
                  }`}
                />
              </button>
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-xs text-neutral-400 uppercase tracking-wide font-medium">
                Horário de execução
              </label>
              <input
                type="time"
                value={autoBackup.horario}
                onChange={(e) => setAutoBackup((p) => ({ ...p, horario: e.target.value }))}
                className="bg-neutral-800 border border-neutral-700 rounded-lg px-4 py-2.5 text-sm text-white focus:outline-none focus:border-[#0055FF] transition-colors w-36"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-xs text-neutral-400 uppercase tracking-wide font-medium">
                Retenção (dias)
              </label>
              <input
                type="number"
                min="7"
                max="365"
                value={autoBackup.retencaoDias}
                onChange={(e) =>
                  setAutoBackup((p) => ({ ...p, retencaoDias: Number(e.target.value) }))
                }
                className="bg-neutral-800 border border-neutral-700 rounded-lg px-4 py-2.5 text-sm text-white focus:outline-none focus:border-[#0055FF] transition-colors w-28"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Histórico de Backups */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-neutral-800 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-white">Histórico de Backups</h3>
          <span className="text-xs text-neutral-500">{backupsMock.length} registros</span>
        </div>

        {recuperacaoConcluida && (
          <div className="mx-6 mt-4 flex items-center gap-2 p-3 bg-emerald-900/30 border border-emerald-800/50 rounded-xl">
            <CheckCircle size={16} className="text-emerald-400" />
            <p className="text-emerald-300 text-sm">Recuperação concluída com sucesso!</p>
          </div>
        )}

        <table className="w-full text-sm mt-2">
          <thead>
            <tr className="border-b border-neutral-800 text-neutral-400 text-xs uppercase">
              <th className="px-6 py-3 text-left">ID</th>
              <th className="px-6 py-3 text-left">Tipo</th>
              <th className="px-6 py-3 text-left">Data / Hora</th>
              <th className="px-6 py-3 text-left">Tamanho</th>
              <th className="px-6 py-3 text-left">Status</th>
              <th className="px-6 py-3 text-left">Ação</th>
            </tr>
          </thead>
          <tbody>
            {backupsMock.map((b) => (
              <tr
                key={b.id}
                className="border-b border-neutral-800/50 hover:bg-neutral-800/30 transition-colors"
              >
                <td className="px-6 py-3 text-neutral-300 font-mono text-xs">{b.id}</td>
                <td className="px-6 py-3">
                  <span
                    className={`px-2 py-0.5 rounded text-xs font-semibold ${
                      b.tipo === "MANUAL"
                        ? "bg-sky-900/50 text-sky-300"
                        : "bg-neutral-700 text-neutral-300"
                    }`}
                  >
                    {b.tipo}
                  </span>
                </td>
                <td className="px-6 py-3 text-neutral-300 font-mono text-xs">{b.data}</td>
                <td className="px-6 py-3 text-neutral-300 text-xs">{b.tamanho}</td>
                <td className="px-6 py-3">
                  <span
                    className={`flex items-center gap-1 w-fit px-2 py-0.5 rounded text-xs font-semibold ${
                      b.status === "CONCLUÍDO"
                        ? "bg-emerald-900/50 text-emerald-400"
                        : "bg-red-900/50 text-red-400"
                    }`}
                  >
                    {b.status === "FALHA" && <AlertTriangle size={10} />}
                    {b.status === "CONCLUÍDO" && <CheckCircle size={10} />}
                    {b.status}
                  </span>
                </td>
                <td className="px-6 py-3">
                  {b.status === "CONCLUÍDO" ? (
                    <button
                      onClick={() => iniciarRecuperacao(b.id)}
                      disabled={recuperando !== null}
                      className="flex items-center gap-1 text-xs px-3 py-1 rounded bg-neutral-700 text-neutral-200 hover:bg-[#0055FF] hover:text-white disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                    >
                      {recuperando === b.id ? (
                        <>
                          <RefreshCw size={12} className="animate-spin" />
                          Recuperando...
                        </>
                      ) : (
                        <>
                          <Upload size={12} />
                          Restaurar
                        </>
                      )}
                    </button>
                  ) : (
                    <span className="text-xs text-neutral-600">—</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default BackupRecuperacao;
