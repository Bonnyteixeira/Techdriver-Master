import { useCallback, useEffect, useState } from 'react';
import {
  getDashboardFranqueado,
  listarCorridas,
  listarMotoristasFranqueado,
  getFinancialSummary,
  type FranchiseeStats,
} from '../services/franchisees.service';

export function useFranchiseeDashboard(tenantId: string) {
  const [stats, setStats] = useState<FranchiseeStats | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetch = useCallback(async () => {
    if (!tenantId) return;
    setLoading(true);
    setError(null);
    try {
      const data = await getDashboardFranqueado(tenantId);
      setStats(data);
    } catch (e: any) {
      setError(e?.response?.data?.message ?? 'Erro ao carregar dashboard');
    } finally {
      setLoading(false);
    }
  }, [tenantId]);

  useEffect(() => { fetch(); }, [fetch]);
  return { stats, loading, error, refetch: fetch };
}

export function useFranchiseeRides(tenantId: string, page = 1, limit = 20) {
  const [data, setData] = useState<any[]>([]);
  const [meta, setMeta] = useState({ total: 0, page: 1, limit: 20, totalPages: 1 });
  const [loading, setLoading] = useState(false);

  const fetch = useCallback(async () => {
    if (!tenantId) return;
    setLoading(true);
    try {
      const result = await listarCorridas(tenantId, page, limit);
      setData(result.data);
      setMeta(result.meta);
    } finally {
      setLoading(false);
    }
  }, [tenantId, page, limit]);

  useEffect(() => { fetch(); }, [fetch]);
  return { data, meta, loading, refetch: fetch };
}

export function useFranchiseeDrivers(tenantId: string, page = 1) {
  const [data, setData] = useState<any[]>([]);
  const [meta, setMeta] = useState({ total: 0, page: 1, limit: 20, totalPages: 1 });
  const [loading, setLoading] = useState(false);

  const fetch = useCallback(async () => {
    if (!tenantId) return;
    setLoading(true);
    try {
      const result = await listarMotoristasFranqueado(tenantId, page);
      setData(result.data);
      setMeta(result.meta);
    } finally {
      setLoading(false);
    }
  }, [tenantId, page]);

  useEffect(() => { fetch(); }, [fetch]);
  return { data, meta, loading, refetch: fetch };
}

export function useFranchiseeFinancial(tenantId: string, month?: number, year?: number) {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  const fetch = useCallback(async () => {
    if (!tenantId) return;
    setLoading(true);
    try {
      const result = await getFinancialSummary(tenantId, month, year);
      setData(result);
    } finally {
      setLoading(false);
    }
  }, [tenantId, month, year]);

  useEffect(() => { fetch(); }, [fetch]);
  return { data, loading, refetch: fetch };
}
