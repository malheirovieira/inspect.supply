"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { listNotifications, markNotificationRead, markAllNotificationsRead, clearNotifications, type NotificationDTO } from "./notificationActions";

type Snapshot = { items: NotificationDTO[]; unreadCount: number };
type Notifications = Snapshot & {
  error: string | null;
  refresh: () => Promise<void>;
  markRead: (id: string) => Promise<void>;
  markAllRead: () => Promise<void>;
  clear: () => Promise<void>;
};
const EMPTY: Snapshot = { items: [], unreadCount: 0 };
const noop = async () => {};
const NotificationsContext = createContext<Notifications>({ ...EMPTY, error: null, refresh: noop, markRead: noop, markAllRead: noop, clear: noop });

export function useNotifications() { return useContext(NotificationsContext); }

// Uma leitura para o sino e o card, limitada à sessão/empresa pelo servidor.
// O provider é remontado por usuário no layout; nenhum dado fica em cache global.
export function NotificationsProvider({ children, enabled }: { children: ReactNode; enabled: boolean }) {
  const [data, setData] = useState<Snapshot>(EMPTY);
  const [error, setError] = useState<string | null>(null);
  const mounted = useRef(false);
  const request = useRef(0);
  const pending = useRef(0);
  const invalidate = useCallback(() => { request.current++; }, []);

  const refresh = useCallback(async () => {
    if (!enabled || pending.current > 0) return;
    const current = ++request.current;
    try {
      const next = await listNotifications();
      if (mounted.current && current === request.current) setData(next);
    } catch {
      // Uma oscilação de rede preserva os itens já carregados; tenta no próximo ciclo.
    }
  }, [enabled]);

  useEffect(() => {
    mounted.current = true;
    if (enabled) void refresh();
    const timer = enabled ? setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, 20_000) : null;
    return () => {
      mounted.current = false;
      invalidate();
      if (timer) clearInterval(timer);
    };
  }, [enabled, refresh, invalidate]);

  async function mutate(action: () => Promise<void>, optimistic: (previous: Snapshot) => Snapshot) {
    if (!enabled) return;
    request.current++; // Leituras anteriores não podem desfazer esta ação.
    pending.current++;
    setError(null);
    setData(optimistic);
    try {
      await action();
    } catch {
      if (mounted.current) setError("Não foi possível atualizar as notificações. Tente novamente.");
    } finally {
      pending.current--;
      if (mounted.current) await refresh();
    }
  }

  const markRead = (id: string) => mutate(() => markNotificationRead(id), (previous) => {
    if (!previous.items.some((n) => n.id === id && !n.read)) return previous;
    return { items: previous.items.map((n) => n.id === id ? { ...n, read: true } : n), unreadCount: Math.max(0, previous.unreadCount - 1) };
  });
  const markAllRead = () => mutate(markAllNotificationsRead, (previous) => ({ items: previous.items.map((n) => ({ ...n, read: true })), unreadCount: 0 }));
  const clear = () => mutate(clearNotifications, () => EMPTY);

  return <NotificationsContext.Provider value={{ ...data, error, refresh, markRead, markAllRead, clear }}>{children}</NotificationsContext.Provider>;
}
