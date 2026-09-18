// Visualização do Score de Saúde da Franquia — anel circular pra nota total +
// radar de 5 eixos pra composição por dimensão. SVG puro, sem biblioteca nova
// (mesmo padrão de MiniBarChart em financeiro/components) — só desenho, os
// números continuam vindo 100% de engine/health-score.ts.
import React, { useId } from "react";
import { DimensaoSaude, ClassificacaoSaude } from "../engine/types";

// Mesma identidade de cor por domínio usada no Dashboard (DIMENSAO_HEX) —
// duplicada aqui porque o componente precisa funcionar standalone (o vértice
// de cada eixo do radar usa a cor "de marca" daquela dimensão, não a cor da
// classificação geral).
const DIMENSAO_HEX: Record<string, string> = {
  "Financeiro": "#34D399", "Operacional": "#38BDF8", "Jurídico": "#C084FC", "Motoristas": "#22D3EE", "Passageiros": "#F472B6",
};

const CLASSIFICACAO_COR: Record<ClassificacaoSaude, string> = {
  "Excelente": "#34D399",
  "Bom": "#38BDF8",
  "Atenção": "#FBBF24",
  "Crítico": "#F87171",
};

/* ─── Anel circular — nota total 0-100 ──────────────────────────────────── */

export const ScoreRing: React.FC<{ total: number; classificacao: ClassificacaoSaude }> = ({ total, classificacao }) => {
  const cor = CLASSIFICACAO_COR[classificacao];
  const tamanho = 176;
  const raio = 70;
  const centro = tamanho / 2;
  const circunferencia = 2 * Math.PI * raio;
  const preenchido = (total / 100) * circunferencia;
  const gradId = `ring-grad-${useId().replace(/:/g, "")}`;

  return (
    <div className="relative flex shrink-0 items-center justify-center" style={{ width: tamanho, height: tamanho }}>
      {/* halo suave atrás do anel — profundidade sem exagero */}
      <div className="absolute inset-3 rounded-full blur-2xl" style={{ backgroundColor: cor, opacity: 0.16 }} />
      <svg width={tamanho} height={tamanho} viewBox={`0 0 ${tamanho} ${tamanho}`} className="-rotate-90 overflow-visible">
        <defs>
          <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={cor} stopOpacity={0.65} />
            <stop offset="100%" stopColor={cor} stopOpacity={1} />
          </linearGradient>
        </defs>
        <circle cx={centro} cy={centro} r={raio} fill="none" stroke="rgba(255,255,255,0.07)" strokeWidth={13} />
        <circle
          cx={centro} cy={centro} r={raio} fill="none" stroke={`url(#${gradId})`} strokeWidth={13} strokeLinecap="round"
          strokeDasharray={`${preenchido} ${circunferencia}`}
          style={{ transition: "stroke-dasharray 700ms ease-out", filter: `drop-shadow(0 0 6px ${cor}77)` }}
        />
      </svg>
      <div className="absolute flex flex-col items-center">
        <span className="text-4xl font-bold text-white">{total}</span>
        <span className="text-[11px] font-semibold uppercase tracking-wide" style={{ color: cor }}>{classificacao}</span>
      </div>
    </div>
  );
};

/* ─── Radar — 5 dimensões ────────────────────────────────────────────────── */

function pontoNoEixo(indice: number, total: number, raioRelativo: number, cx: number, cy: number, raioMax: number) {
  const angulo = -Math.PI / 2 + (indice * 2 * Math.PI) / total;
  return { x: cx + raioMax * raioRelativo * Math.cos(angulo), y: cy + raioMax * raioRelativo * Math.sin(angulo) };
}

export const RadarSaude: React.FC<{ dimensoes: DimensaoSaude[]; cor: string }> = ({ dimensoes, cor }) => {
  const tamanho = 280;
  const cx = tamanho / 2;
  const cy = tamanho / 2 - 6;
  const raioMax = 88;
  const n = dimensoes.length;
  const aneis = [0.25, 0.5, 0.75, 1];
  const gradId = `radar-grad-${useId().replace(/:/g, "")}`;
  const glowId = `radar-glow-${useId().replace(/:/g, "")}`;

  const pontosDado = dimensoes.map((d, i) => pontoNoEixo(i, n, Math.max(d.pontuacao, 2) / 100, cx, cy, raioMax));
  const pathDado = `${pontosDado.map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ")} Z`;

  return (
    <svg width={tamanho} height={tamanho} viewBox={`0 0 ${tamanho} ${tamanho}`} className="mx-auto overflow-visible">
      <defs>
        <radialGradient id={gradId} cx="50%" cy="50%" r="65%">
          <stop offset="0%" stopColor={cor} stopOpacity={0.38} />
          <stop offset="100%" stopColor={cor} stopOpacity={0.06} />
        </radialGradient>
        <filter id={glowId} x="-40%" y="-40%" width="180%" height="180%">
          <feGaussianBlur stdDeviation="4" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      {/* grade de fundo */}
      {aneis.map((r) => {
        const pontos = Array.from({ length: n }, (_, i) => pontoNoEixo(i, n, r, cx, cy, raioMax));
        return (
          <polygon
            key={r}
            points={pontos.map((p) => `${p.x},${p.y}`).join(" ")}
            fill="none"
            stroke="rgba(255,255,255,0.07)"
            strokeDasharray={r === 1 ? undefined : "2 4"}
            strokeWidth={1}
          />
        );
      })}
      {/* eixos */}
      {dimensoes.map((_, i) => {
        const ponta = pontoNoEixo(i, n, 1, cx, cy, raioMax);
        return <line key={i} x1={cx} y1={cy} x2={ponta.x} y2={ponta.y} stroke="rgba(255,255,255,0.07)" strokeWidth={1} />;
      })}
      {/* área de dado, com brilho suave */}
      <path
        d={pathDado} fill={`url(#${gradId})`} stroke={cor} strokeWidth={2.5} strokeLinejoin="round"
        filter={`url(#${glowId})`} style={{ transition: "d 700ms ease-out" }}
      />
      {pontosDado.map((p, i) => {
        const corEixo = DIMENSAO_HEX[dimensoes[i].nome] ?? cor;
        return (
          <circle key={i} cx={p.x} cy={p.y} r={4.5} fill={corEixo} stroke="#0a0a0a" strokeWidth={2} />
        );
      })}
      {/* labels */}
      {dimensoes.map((d, i) => {
        const posLabel = pontoNoEixo(i, n, 1.3, cx, cy, raioMax);
        const ancora = Math.abs(posLabel.x - cx) < 4 ? "middle" : posLabel.x > cx ? "start" : "end";
        return (
          <text
            key={d.nome}
            x={posLabel.x} y={posLabel.y}
            textAnchor={ancora}
            dominantBaseline="middle"
            fill={DIMENSAO_HEX[d.nome] ?? "#a3a3a3"}
            style={{ fontSize: 11, fontWeight: 700 }}
          >
            {d.nome}
          </text>
        );
      })}
    </svg>
  );
};
