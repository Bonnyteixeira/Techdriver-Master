import { useCallback, useEffect, useState } from 'react';
import { listarLeads, atualizarStatusLead, type Lead, type LeadsPaginated } from '../services/leads.service';

interface UseLeadsOptions {
  page?: number;
  limit?: number;
  type?: string;
  status?: string;
}

export function useLeads(options: UseLeadsOptions = {}) {
  const { page = 1, limit = 20, type, status } = options;

  const [data, setData] = useState<Lead[]>([]);
  const [meta, setMeta] = useState({ total: 0, page: 1, limit: 20, totalPages: 1 });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetch = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result: LeadsPaginated = await listarLeads(page, limit, type, status);
      setData(result.data);
      setMeta(result.meta);
    } catch (e: any) {
      setError(e?.response?.data?.message ?? 'Erro ao carregar leads');
    } finally {
      setLoading(false);
    }
  }, [page, limit, type, status]);

  useEffect(() => { fetch(); }, [fetch]);

  const updateStatus = useCallback(async (id: string, newStatus: string, notes?: string) => {
    await atualizarStatusLead(id, newStatus, notes);
    await fetch();
  }, [fetch]);

  return { data, meta, loading, error, refetch: fetch, updateStatus };
}
