"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Bell, Check, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { useNotifications } from "./NotificationsProvider";
import { BellIcon } from "./shellIcons";

function timeAgo(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const minutes = Math.floor(diffMs / 60_000);
  if (minutes < 1) return "agora";
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} h`;
  const days = Math.floor(hours / 24);
  return `${days} d`;
}

// variant "shell" (casca nova): botão e ícone exatos do protótipo; não lidas
// = ponto azul no canto (o mesmo indicador do trilho), sem o balanço.
export function NotificationBell({ variant = "default" }: { variant?: "default" | "shell" }) {
  const shell = variant === "shell";
  const { items, unreadCount, refresh, markRead, markAllRead, clear, error } = useNotifications();
  const [open, setOpen] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function handleClickOutside(e: MouseEvent) {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [open]);

  async function handleToggleOpen() {
    setOpen((prev) => !prev);
    if (!open) await refresh();
  }

  async function handleItemClick(id: string) {
    if (!items.some((n) => n.id === id && !n.read)) return;
    await markRead(id);
  }

  return (
    <div ref={wrapperRef} style={{ position: "relative" }}>
      <button
        type="button"
        onClick={handleToggleOpen}
        aria-label={unreadCount > 0 ? `Notificações: ${unreadCount} não lidas` : "Notificações"}
        aria-expanded={open}
        title={unreadCount > 0 ? `${unreadCount} notificações não lidas` : "Notificações"}
        className={shell ? cn("shell-topbar__bell", unreadCount > 0 && "shell-topbar__bell--unread") : cn("fin-header__bell", unreadCount > 0 && "fin-header__bell--unread")}
      >
        {shell ? <BellIcon size={18} strokeWidth={1.7} /> : <Bell size={18} className="fin-header__bell-icon" aria-hidden="true" />}
      </button>

      {open && (
        <div className="fin-notif-panel">
          <div className="fin-notif-panel__header">
            <span className="fin-notif-panel__title">Notificações</span>
            <div className="fin-notif-panel__actions">
              <button type="button" onClick={markAllRead} title="Marcar como lido" aria-label="Marcar como lido">
                <Check size={14} />
              </button>
              <button type="button" onClick={clear} title="Limpar notificações" aria-label="Limpar notificações">
                <Trash2 size={14} />
              </button>
            </div>
          </div>

          <div className="fin-notif-panel__list">
            {error && <p role="alert" className="fin-field-error">{error}</p>}
            {items.length === 0 ? (
              <p className="fin-notif-empty">Nenhuma notificação por aqui.</p>
            ) : (
              items.map((n) => {
                const content = (
                  <>
                    <div className="fin-notif-item__row">
                      <span className="fin-notif-item__title">{n.title}</span>
                      <span className="fin-notif-item__time">{timeAgo(n.createdAt)}</span>
                    </div>
                    <p className="fin-notif-item__message">{n.message}</p>
                  </>
                );
                return n.link ? (
                  <Link
                    key={n.id}
                    href={n.link}
                    className={cn("fin-notif-item", !n.read && "fin-notif-item--unread")}
                    onClick={() => handleItemClick(n.id)}
                  >
                    {content}
                  </Link>
                ) : (
                  <button
                    key={n.id}
                    type="button"
                    className={cn("fin-notif-item", !n.read && "fin-notif-item--unread")}
                    onClick={() => handleItemClick(n.id)}
                  >
                    {content}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
