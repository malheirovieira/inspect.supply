"use client";

import Link from "next/link";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import {
  NavigationMenu, NavigationMenuContent, NavigationMenuItem, NavigationMenuLink,
  NavigationMenuList, NavigationMenuTrigger, NavigationMenuViewport,
} from "@/components/ui/navigation-menu";
import { activeRailLink, type RailNavLink, type RailNavModule } from "@/lib/navigation/railNavigation";
import { navWheelDelta, startsTopNavGroup, topNavModel, type TopNavEntry } from "@/lib/navigation/topNavigation";
import { SoonTitle } from "./SoonTitle";

// Menus abrem só com clique ou teclado, nunca ao passar o mouse (pedido de
// 2026-10-27): o NavigationMenu do Radix abre/fecha pelo ponteiro, e cancelar
// esses eventos no gatilho e no painel desliga o hover sem perder o resto
// (clique, Esc, clique fora, setas).
const CLICK_ONLY = {
  onPointerMove: (event: { preventDefault: () => void }) => event.preventDefault(),
  onPointerLeave: (event: { preventDefault: () => void }) => event.preventDefault(),
};

// Mesmas rotas, permissões e contadores do trilho. Interação e viewport
// compartilhado pelo NavigationMenu Radix (referência enviada em 26/10/2026).
type Props = {
  modules: RailNavModule[];
  pathname: string;
  search: string;
  counts: Partial<Record<string, number>>;
  dots: Partial<Record<string, boolean>>;
  // Nas pontas da barra (2026-10-30): a foto no canto esquerdo e os atalhos
  // (janelas abertas, Ajuda, sino) no direito; os módulos ficam no centro.
  start?: ReactNode;
  end?: ReactNode;
};


function Count({ value }: { value: number }) {
  return (
    <span className="shell-topnav__badge">
      <span aria-hidden="true">{value > 99 ? "99+" : value}</span>
      <span className="sr-only">{value === 1 ? "(1 novo)" : `(${value} novos)`}</span>
    </span>
  );
}

export function TopNav({ modules, pathname, search, counts, dots, start, end }: Props) {
  const model = useMemo(() => topNavModel(modules), [modules]);
  const active = activeRailLink(pathname, search, modules);
  const [openId, setOpenId] = useState("");
  const [panelLeft, setPanelLeft] = useState(16);
  const [viewport, setViewport] = useState<HTMLDivElement | null>(null);
  const navRef = useRef<HTMLElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const buttons = useRef(new Map<string, HTMLElement | null>());

  useEffect(() => setOpenId(""), [pathname, search]);
  useEffect(() => {
    if (!openId) return;
    const closeOnOutsideClick = (event: PointerEvent) => {
      if (!navRef.current?.contains(event.target as Node)) setOpenId("");
    };
    document.addEventListener("pointerdown", closeOnOutsideClick, true);
    return () => document.removeEventListener("pointerdown", closeOnOutsideClick, true);
  }, [openId]);
  useEffect(() => {
    const close = () => setOpenId("");
    document.addEventListener("supply:workspace-navigate", close);
    return () => document.removeEventListener("supply:workspace-navigate", close);
  }, []);

  // O scroll vertical do mouse move só os módulos do meio. Listener nativo
  // não passivo permite impedir que a página role junto; Ctrl preserva o zoom.
  useEffect(() => {
    const scroller = scrollRef.current;
    if (!scroller) return;
    const onWheel = (event: WheelEvent) => {
      if (event.ctrlKey || event.defaultPrevented || scroller.scrollWidth <= scroller.clientWidth) return;
      const delta = navWheelDelta(event.deltaX, event.deltaY, event.deltaMode, scroller.clientWidth);
      if (!delta) return;
      event.preventDefault();
      setOpenId("");
      scroller.scrollLeft += delta;
    };
    scroller.addEventListener("wheel", onWheel, { passive: false });
    return () => scroller.removeEventListener("wheel", onWheel);
  }, []);

  // Viewport compartilhado acompanha o gatilho e fica dentro da barra.
  useLayoutEffect(() => {
    if (!openId) return;
    const nav = navRef.current;
    const button = buttons.current.get(openId);
    if (!nav || !viewport || !button) return;
    const position = () => {
      const bounds = nav.getBoundingClientRect();
      const anchor = button.getBoundingClientRect();
      const scroller = scrollRef.current;
      if (scroller?.contains(button)) {
        const visible = scroller.getBoundingClientRect();
        if (anchor.right <= visible.left || anchor.left >= visible.right) {
          setOpenId("");
          return;
        }
      }
      const padding = parseFloat(getComputedStyle(nav).paddingLeft) || 0;
      const desired = anchor.left - bounds.left;
      setPanelLeft(Math.max(padding, Math.min(desired, bounds.width - viewport.getBoundingClientRect().width - padding)));
    };
    position();
    const observer = new ResizeObserver(position);
    observer.observe(viewport);
    observer.observe(nav);
    const scroller = scrollRef.current;
    scroller?.addEventListener("scroll", position, { passive: true });
    return () => {
      observer.disconnect();
      scroller?.removeEventListener("scroll", position);
    };
  }, [openId, viewport]);

  // Preserva o atalho anterior: ↓ também abre um menu ainda fechado.
  // Com ele aberto, entrada e navegação entre itens ficam com o Radix.
  const onTriggerKeyDown = (id: string) => (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key !== "ArrowDown" || openId === id) return;
    event.preventDefault();
    setOpenId(id);
    requestAnimationFrame(() => {
      if (buttons.current.get(id)?.getAttribute("aria-expanded") !== "true") return;
      navRef.current?.querySelector<HTMLElement>(`[data-topnav-panel="${id}"] [data-topnav-item]`)?.focus();
    });
  };

  const itemLink = (module: RailNavModule, link: RailNavLink) => {
    const current = active?.moduleId === module.id && active.linkId === link.id;
    const count = counts[link.id];
    const description = link.description;
    return (
      <li key={link.id}>
        <NavigationMenuLink asChild active={current}>
          <Link href={link.href} className="shell-topnav__item" data-topnav-item data-topnav-link={link.id} data-soon={link.soon || undefined}>
            <span className="shell-topnav__item-copy">
              <span className="shell-topnav__item-label">
                {link.soon && !link.quiet ? <SoonTitle name={link.name} /> : link.name}
              </span>
              {description && <span className="shell-topnav__item-desc">{description}</span>}
            </span>
            {count ? <Count value={count} /> : null}
          </Link>
        </NavigationMenuLink>
      </li>
    );
  };

  const panel = (id: string, title: string, description: string | undefined, children: ReactNode, columns: boolean) => (
    <NavigationMenuContent {...CLICK_ONLY} className="shell-topnav__panel" data-topnav-panel={id} data-columns={columns ? "2" : "1"}>
      <div className="shell-topnav__panel-head">
        <div className="shell-topnav__panel-title">{title}</div>
        {description && <div className="shell-topnav__panel-desc">{description}</div>}
      </div>
      <ul className="shell-topnav__items">{children}</ul>
    </NavigationMenuContent>
  );

  const moduleLabel = (entry: TopNavEntry) => {
    const Icon = entry.module.icon;
    return (
      <>
        <Icon size={16} strokeWidth={1.7} aria-hidden="true" />
        {entry.module.name}
        {dots[entry.module.id] && <span aria-hidden="true" className="shell-topnav__dot" />}
      </>
    );
  };

  const moduleItem = (entry: TopNavEntry, index: number, entries: TopNavEntry[]) => {
    const navModule = entry.module;
    const current = active?.moduleId === navModule.id;
    const label = dots[navModule.id] ? `${navModule.name} — tem novidade` : undefined;
    return (
      <NavigationMenuItem key={navModule.id} value={navModule.id} className="shell-topnav__wrap" data-group-start={startsTopNavGroup(entries, index) || undefined}>
        {entry.kind === "link" ? (
          <NavigationMenuLink asChild active={current}>
            <Link href={entry.href} className="shell-topnav__module" aria-label={label} data-topnav-module={navModule.id}>
              {moduleLabel(entry)}
            </Link>
          </NavigationMenuLink>
        ) : (
          <>
            <NavigationMenuTrigger
              {...CLICK_ONLY}
              ref={(el) => { buttons.current.set(navModule.id, el); }}
              className="shell-topnav__module"
              aria-current={current ? "page" : undefined}
              aria-label={label}
              onKeyDown={onTriggerKeyDown(navModule.id)}
              data-topnav-module={navModule.id}
            >
              {moduleLabel(entry)}
            </NavigationMenuTrigger>
            {panel(navModule.id, navModule.name, navModule.description, navModule.links.map((link) => itemLink(navModule, link)), navModule.links.length > 2)}
          </>
        )}
      </NavigationMenuItem>
    );
  };

  return (
    <NavigationMenu
      ref={navRef}
      aria-label="Módulos"
      className="shell-topnav"
      value={openId}
      onValueChange={setOpenId}
      delayDuration={200}
      skipDelayDuration={300}
      viewport={false}
      style={{ "--shell-nav-panel-x": `${panelLeft}px` } as CSSProperties}
    >
      {start && <div className="shell-topnav__side" data-topnav-start>{start}</div>}
      <NavigationMenuList className="shell-topnav__list">
        <li className="shell-topnav__fixed" role="presentation">
          <ul className="shell-topnav__group-list" aria-label="Atalhos fixos">
            {model.fixed.map(moduleItem)}
          </ul>
        </li>
        <li className="shell-topnav__scroll-zone" role="presentation" data-separated={model.fixed.length > 0 && model.scrolling.length > 0 || undefined}>
          <div ref={scrollRef} className="shell-topnav__scroll" role="region" aria-label="Módulos com rolagem horizontal" tabIndex={0} data-topnav-scroll>
            <ul className="shell-topnav__group-list" aria-label="Módulos">
              {model.scrolling.map(moduleItem)}
            </ul>
          </div>
        </li>
      </NavigationMenuList>
      {end && <div className="shell-topnav__side shell-topnav__side--end" data-topnav-end>{end}</div>}

      <NavigationMenuViewport ref={setViewport} />
    </NavigationMenu>
  );
}
