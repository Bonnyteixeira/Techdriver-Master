import { useCallback, useEffect, useRef, useState } from "react";
import api from "../services/api";

const LEADS_KEY = "@techdriver:leads_last_seen";
const DRIVERS_KEY = "@techdriver:motoristas_pending_seen";
const POLL_MS = 30_000;

export interface NotificationDriver {
  id: string;
  name: string;
  phone?: string;
  city?: string;
  state?: string;
  cnhCategory?: string;
  createdAt: string;
}

export interface NotificationLead {
  id: string;
  type: "CONTACT" | "FRANCHISE";
  name: string;
  email: string;
  phone?: string;
  city?: string;
  state?: string;
  interest?: string;
  createdAt: string;
}

interface AdminNotificationsData {
  pendingDrivers: { count: number; items: NotificationDriver[] };
  recentLeads: { count: number; items: NotificationLead[] };
}

interface UseAdminNotificationsReturn {
  allLeads: NotificationLead[];
  newLeads: NotificationLead[];
  pendingDrivers: NotificationDriver[];
  newDrivers: NotificationDriver[];
  markLeadsSeen: () => void;
  markDriversSeen: () => void;
}

export function useAdminNotifications(): UseAdminNotificationsReturn {
  const [allLeads, setAllLeads] = useState<NotificationLead[]>([]);
  const [newLeads, setNewLeads] = useState<NotificationLead[]>([]);
  const [pendingDrivers, setPendingDrivers] = useState<NotificationDriver[]>([]);
  const [newDrivers, setNewDrivers] = useState<NotificationDriver[]>([]);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const fetchSummary = useCallback(async () => {
    try {
      const { data } = await api.get<{ success: boolean; data: AdminNotificationsData }>(
        "/admin/notifications",
      );

      const leads = data.data.recentLeads.items;
      const drivers = data.data.pendingDrivers.items;

      const leadsCutoff = new Date(localStorage.getItem(LEADS_KEY) ?? new Date().toISOString());
      const driversCutoff = new Date(localStorage.getItem(DRIVERS_KEY) ?? new Date().toISOString());

      setAllLeads(leads);
      setNewLeads(leads.filter((l) => new Date(l.createdAt) > leadsCutoff));
      setPendingDrivers(drivers);
      setNewDrivers(drivers.filter((d) => new Date(d.createdAt) > driversCutoff));
    } catch {
      /* silently ignore — background poll */
    }
  }, []);

  useEffect(() => {
    if (!localStorage.getItem(LEADS_KEY))
      localStorage.setItem(LEADS_KEY, new Date().toISOString());
    if (!localStorage.getItem(DRIVERS_KEY))
      localStorage.setItem(DRIVERS_KEY, new Date().toISOString());

    void fetchSummary();
    intervalRef.current = setInterval(fetchSummary, POLL_MS);
    return () => { if (intervalRef.current) clearInterval(intervalRef.current); };
  }, [fetchSummary]);

  const markLeadsSeen = useCallback(() => {
    localStorage.setItem(LEADS_KEY, new Date().toISOString());
    setNewLeads([]);
  }, []);

  const markDriversSeen = useCallback(() => {
    localStorage.setItem(DRIVERS_KEY, new Date().toISOString());
    setNewDrivers([]);
  }, []);

  return { allLeads, newLeads, pendingDrivers, newDrivers, markLeadsSeen, markDriversSeen };
}
