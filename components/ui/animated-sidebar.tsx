"use client";
// beui.dev/components/motion/animated-sidebar — adaptado pra este projeto:
// - Importa de "framer-motion" (já instalado, v13) em vez de "motion/react":
//   é a mesma biblioteca (o pacote "motion" só reexporta o framer-motion), e
//   instalar os dois duplicaria o bundle.
// - Tailwind 3.4: sintaxe v4 `w-(--x)` virou `w-[var(--x)]`.
// - Este projeto não tem o tema do shadcn (e já usa a classe `text-muted`
//   com outro sentido), então os tokens background/foreground/muted/border/
//   ring viraram a paleta `neutral` nativa do Tailwind — mesmo visual do
//   componente original, sem afetar outras telas.
// - React 18 não suporta o atributo `inert` como prop: aplicado via ref.
// - Links usam o <Link> do Next (navegação sem recarregar a página).
// - Rótulos de acessibilidade padrão em português.

import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { AnimatePresence, type HTMLMotionProps, motion, useReducedMotion, type Variants } from "framer-motion";
import {
  type ButtonHTMLAttributes,
  type CSSProperties,
  createContext,
  forwardRef,
  type HTMLAttributes,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { createPortal } from "react-dom";
import { EASE_DRAWER, EASE_OUT, SPRING_LAYOUT, SPRING_PRESS } from "@/components/ui/animated-sidebar-utils/ease";
import { cn } from "@/lib/utils";

const MotionLink = motion.create(Link);

type SidebarState = "expanded" | "collapsed";
type SidebarSide = "left" | "right";
type SidebarVariant = "sidebar" | "floating" | "inset";
type SidebarCollapsible = "offcanvas" | "icon" | "none";

const MOBILE_QUERY = "(max-width: 767px)";
const SIDEBAR_KEYBOARD_SHORTCUT = "b";

const PANEL_TRANSITION = {
  duration: 0.36,
  ease: EASE_DRAWER,
} as const;

// The desktop rail settles at a hard zero-width boundary. Keep the spring
// critically damped so it cannot overshoot, pause against that boundary, and
// then snap back during the final frame.
const SIDEBAR_MORPH_TRANSITION = {
  type: "spring",
  stiffness: 380,
  damping: 35,
  mass: 0.75,
} as const;

const LABEL_ENTER_TRANSITION = {
  duration: 0.2,
  delay: 0.08,
  ease: EASE_OUT,
} as const;

const LABEL_EXIT_TRANSITION = {
  duration: 0.12,
  ease: EASE_OUT,
} as const;

const SUBMENU_TRANSITION = {
  duration: 0.18,
  ease: EASE_OUT,
} as const;

const SUBMENU_VARIANTS: Variants = {
  closed: {
    opacity: 0,
    clipPath: "inset(0 0 100% 0 round 8px)",
    transition: {
      duration: 0.14,
      ease: EASE_OUT,
      staggerChildren: 0.025,
      staggerDirection: -1,
    },
  },
  open: {
    opacity: 1,
    clipPath: "inset(0 0 0% 0 round 8px)",
    transition: {
      duration: 0.2,
      delayChildren: 0.035,
      ease: EASE_OUT,
      staggerChildren: 0.045,
    },
  },
};

const SUBMENU_ITEM_VARIANTS: Variants = {
  closed: {
    opacity: 0,
    y: -6,
    filter: "blur(3px)",
  },
  open: {
    opacity: 1,
    y: 0,
    filter: "blur(0px)",
    transition: SUBMENU_TRANSITION,
  },
};

const REDUCED_TRANSITION = {
  duration: 0.16,
  ease: EASE_OUT,
} as const;

const FOCUSABLE_SELECTOR = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  "[tabindex]:not([tabindex='-1'])",
].join(",");

function subscribeToMobileQuery(callback: () => void) {
  const query = window.matchMedia(MOBILE_QUERY);
  query.addEventListener("change", callback);
  return () => query.removeEventListener("change", callback);
}

function getMobileSnapshot() {
  return window.matchMedia(MOBILE_QUERY).matches;
}

function getServerMobileSnapshot() {
  return false;
}

function useIsMobile() {
  return useSyncExternalStore(subscribeToMobileQuery, getMobileSnapshot, getServerMobileSnapshot);
}

interface AnimatedSidebarContextValue {
  isMobile: boolean;
  layoutId: string;
  open: boolean;
  openMobile: boolean;
  reduce: boolean;
  setOpen: (open: boolean) => void;
  setOpenMobile: (open: boolean) => void;
  state: SidebarState;
  toggleSidebar: () => void;
  triggerRef: React.MutableRefObject<HTMLButtonElement | null>;
}

const AnimatedSidebarContext = createContext<AnimatedSidebarContextValue | null>(null);

interface AnimatedSidebarPanelContextValue {
  collapsed: boolean;
  collapsible: SidebarCollapsible;
  side: SidebarSide;
}

const AnimatedSidebarPanelContext = createContext<AnimatedSidebarPanelContextValue | null>(null);

export function useAnimatedSidebar() {
  const context = useContext(AnimatedSidebarContext);
  if (!context) {
    throw new Error("useAnimatedSidebar must be used inside AnimatedSidebarProvider.");
  }
  return context;
}

function useAnimatedSidebarPanel() {
  const context = useContext(AnimatedSidebarPanelContext);
  if (!context) {
    throw new Error("Animated Sidebar parts must be used inside AnimatedSidebar.");
  }
  return context;
}

type SidebarProviderStyle = CSSProperties & {
  "--sidebar-width"?: string;
  "--sidebar-width-icon"?: string;
  "--sidebar-width-mobile"?: string;
};

export interface AnimatedSidebarProviderProps extends HTMLAttributes<HTMLDivElement> {
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  openMobile?: boolean;
  defaultOpenMobile?: boolean;
  onOpenMobileChange?: (open: boolean) => void;
  style?: SidebarProviderStyle;
  // Ctrl/Cmd+B recolhe/abre. false = sem atalho (menu superior da casca nova).
  keyboardShortcut?: boolean;
}

export function AnimatedSidebarProvider({
  children,
  open,
  defaultOpen = true,
  onOpenChange,
  openMobile,
  defaultOpenMobile = false,
  onOpenMobileChange,
  className,
  style,
  keyboardShortcut = true,
  ...props
}: AnimatedSidebarProviderProps) {
  const [internalOpen, setInternalOpen] = useState(defaultOpen);
  const [internalOpenMobile, setInternalOpenMobile] = useState(defaultOpenMobile);
  const isMobile = useIsMobile();
  const reduce = useReducedMotion() ?? false;
  const generatedId = useId();
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const desktopOpen = open ?? internalOpen;
  const mobileOpen = openMobile ?? internalOpenMobile;

  const setOpen = useCallback(
    (nextOpen: boolean) => {
      if (open === undefined) setInternalOpen(nextOpen);
      onOpenChange?.(nextOpen);
    },
    [onOpenChange, open]
  );

  const setOpenMobile = useCallback(
    (nextOpen: boolean) => {
      if (openMobile === undefined) setInternalOpenMobile(nextOpen);
      onOpenMobileChange?.(nextOpen);
    },
    [onOpenMobileChange, openMobile]
  );

  const toggleSidebar = useCallback(() => {
    if (isMobile) setOpenMobile(!mobileOpen);
    else setOpen(!desktopOpen);
  }, [desktopOpen, isMobile, mobileOpen, setOpen, setOpenMobile]);

  useEffect(() => {
    if (!keyboardShortcut) return;
    const handleShortcut = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() === SIDEBAR_KEYBOARD_SHORTCUT && (event.metaKey || event.ctrlKey)) {
        event.preventDefault();
        toggleSidebar();
      }
    };

    window.addEventListener("keydown", handleShortcut);
    return () => window.removeEventListener("keydown", handleShortcut);
  }, [toggleSidebar, keyboardShortcut]);

  return (
    <AnimatedSidebarContext.Provider
      value={{
        isMobile,
        layoutId: `${generatedId}-active`,
        open: desktopOpen,
        openMobile: mobileOpen,
        reduce,
        setOpen,
        setOpenMobile,
        state: desktopOpen ? "expanded" : "collapsed",
        toggleSidebar,
        triggerRef,
      }}
    >
      <div
        {...props}
        data-slot="sidebar-wrapper"
        data-state={desktopOpen ? "expanded" : "collapsed"}
        style={{
          // Padrão visual v2: 232px aberta, 68px recolhida.
          "--sidebar-width": "232px",
          "--sidebar-width-icon": "68px",
          "--sidebar-width-mobile": "18rem",
          ...style,
        } as CSSProperties}
        className={cn("group/sidebar-wrapper flex min-h-svh w-full min-w-0", className)}
      >
        {children}
      </div>
    </AnimatedSidebarContext.Provider>
  );
}

function MobileSidebar({
  ariaLabel,
  children,
  className,
  side,
}: {
  ariaLabel: string;
  children: ReactNode;
  className?: string;
  side: SidebarSide;
}) {
  const context = useAnimatedSidebar();
  const panelRef = useRef<HTMLDivElement>(null);
  const [mounted, setMounted] = useState(false);
  // The sheet is mounted for as long as the viewport is mobile, so it hides
  // itself while closed rather than sitting there transparent and interactive.
  // Opening shows it in the same commit that starts the slide — a delayed show
  // would run the focus effect below against a still-hidden panel, and focus()
  // on a hidden element is ignored. Closing waits for the slide to finish, and
  // the panel's own exit tells us when that is: no duration to keep in sync.
  const [hidden, setHidden] = useState(!context.openMobile);
  // The completion callback fires for the open slide too, and it reads state
  // from whenever motion settles: a ref keeps it on the current one.
  const openMobileRef = useRef(context.openMobile);

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    openMobileRef.current = context.openMobile;
    if (context.openMobile) setHidden(false);
  }, [context.openMobile]);

  // React 18 não aceita `inert` como prop — aplicado direto no elemento.
  useEffect(() => {
    if (panelRef.current) panelRef.current.inert = !context.openMobile;
  }, [context.openMobile, mounted]);

  useEffect(() => {
    if (!context.openMobile) return;

    const body = document.body;
    const scrollY = window.scrollY;
    const previousBodyStyles = {
      left: body.style.left,
      overflow: body.style.overflow,
      position: body.style.position,
      right: body.style.right,
      top: body.style.top,
    };

    body.style.position = "fixed";
    body.style.top = `-${scrollY}px`;
    body.style.left = "0";
    body.style.right = "0";
    body.style.overflow = "hidden";

    const focusFrame = requestAnimationFrame(() => {
      const firstFocusable = panelRef.current?.querySelector<HTMLElement>(FOCUSABLE_SELECTOR);
      (firstFocusable ?? panelRef.current)?.focus({ preventScroll: true });
    });

    const trigger = context.triggerRef;
    return () => {
      cancelAnimationFrame(focusFrame);
      body.style.position = previousBodyStyles.position;
      body.style.top = previousBodyStyles.top;
      body.style.left = previousBodyStyles.left;
      body.style.right = previousBodyStyles.right;
      body.style.overflow = previousBodyStyles.overflow;
      window.scrollTo(0, scrollY);
      trigger.current?.focus({ preventScroll: true });
    };
  }, [context.openMobile, context.triggerRef]);

  if (!mounted) return null;

  // This container groups the sheet for hiding and the z-index and carries no
  // box: both children are `fixed` and resolve against the viewport themselves.
  return createPortal(
    <div
      className={cn(
        "pointer-events-none fixed left-0 top-0 z-50 size-0 md:hidden",
        hidden && !context.openMobile ? "invisible" : "visible"
      )}
    >
      <motion.button
        type="button"
        aria-label="Fechar menu"
        tabIndex={context.openMobile ? 0 : -1}
        initial={false}
        animate={{ opacity: context.openMobile ? 1 : 0 }}
        transition={context.reduce ? REDUCED_TRANSITION : PANEL_TRANSITION}
        onClick={() => context.setOpenMobile(false)}
        className={cn(
          "fixed inset-0 bg-black/40",
          context.openMobile ? "pointer-events-auto" : "pointer-events-none"
        )}
      />

      <motion.div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={ariaLabel}
        aria-hidden={!context.openMobile}
        tabIndex={-1}
        data-mobile="true"
        data-state={context.openMobile ? "expanded" : "collapsed"}
        data-side={side}
        initial={false}
        animate={{
          opacity: context.reduce ? (context.openMobile ? 1 : 0) : 1,
          x: context.reduce ? 0 : context.openMobile ? "0%" : side === "left" ? "-100%" : "100%",
        }}
        transition={context.reduce ? REDUCED_TRANSITION : PANEL_TRANSITION}
        onAnimationComplete={() => {
          if (!openMobileRef.current) setHidden(true);
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.preventDefault();
            context.setOpenMobile(false);
            return;
          }

          if (event.key !== "Tab") return;
          const focusable = panelRef.current
            ? Array.from(panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR))
            : [];

          if (focusable.length === 0) {
            event.preventDefault();
            panelRef.current?.focus();
            return;
          }

          const first = focusable[0];
          const last = focusable[focusable.length - 1];
          if (event.shiftKey && document.activeElement === first) {
            event.preventDefault();
            last.focus();
          } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault();
            first.focus();
          }
        }}
        className={cn(
          "pointer-events-auto fixed inset-y-0 flex h-dvh w-[var(--sidebar-width-mobile)] max-w-[88vw] flex-col overflow-hidden",
          "border-[var(--sidebar-border)] bg-[var(--sidebar-bg)] text-[var(--sidebar-text)] shadow-2xl will-change-transform",
          side === "left" ? "left-0 border-r" : "right-0 border-l",
          !context.openMobile && "pointer-events-none",
          className
        )}
      >
        <AnimatedSidebarPanelContext.Provider value={{ collapsed: false, collapsible: "none", side }}>
          {children}
        </AnimatedSidebarPanelContext.Provider>
      </motion.div>
    </div>,
    document.body
  );
}

export interface AnimatedSidebarProps extends Omit<HTMLMotionProps<"aside">, "children"> {
  children?: ReactNode;
  side?: SidebarSide;
  variant?: SidebarVariant;
  collapsible?: SidebarCollapsible;
  ariaLabel?: string;
  panelClassName?: string;
}

export const AnimatedSidebar = forwardRef<HTMLElement, AnimatedSidebarProps>(function AnimatedSidebar(
  {
    side = "left",
    variant = "sidebar",
    collapsible = "icon",
    ariaLabel = "Menu",
    children,
    className,
    panelClassName,
    style,
    ...props
  },
  forwardedRef
) {
  const context = useAnimatedSidebar();
  const collapsed = collapsible !== "none" && !context.open;
  const offcanvas = collapsed && collapsible === "offcanvas";
  const width = offcanvas ? "0px" : collapsed ? "var(--sidebar-width-icon)" : "var(--sidebar-width)";

  if (context.isMobile) {
    return (
      <MobileSidebar ariaLabel={ariaLabel} className={className} side={side}>
        {children}
      </MobileSidebar>
    );
  }

  return (
    <motion.aside
      {...props}
      ref={forwardedRef}
      initial={false}
      aria-label={ariaLabel}
      data-slot="sidebar"
      data-state={collapsed ? "collapsed" : "expanded"}
      data-collapsible={collapsible}
      data-variant={variant}
      data-side={side}
      animate={{ width }}
      transition={context.reduce ? { duration: 0 } : SIDEBAR_MORPH_TRANSITION}
      style={style}
      className={cn(
        // z-30: a sombra da barra (--sidebar-shadow) fica por cima da área da
        // página e da barra do topo (z-20), como no padrão v2 rev. 2.
        "group/sidebar relative z-30 hidden h-auto shrink-0 will-change-[width] md:block",
        "peer",
        side === "right" && "order-last",
        className
      )}
    >
      <motion.div
        initial={false}
        animate={{
          opacity: offcanvas ? 0 : 1,
          x: offcanvas ? (side === "left" ? "-100%" : "100%") : "0%",
        }}
        transition={context.reduce ? REDUCED_TRANSITION : PANEL_TRANSITION}
        className={cn(
          "sticky top-0 flex h-svh w-full flex-col overflow-hidden bg-[var(--sidebar-bg)] text-[var(--sidebar-text)]",
          collapsible === "offcanvas" && "w-[var(--sidebar-width)]",
          // Barra branca: separada do conteúdo pela sombra leve, sem borda.
          variant === "sidebar" && "[box-shadow:var(--sidebar-shadow)]",
          variant === "floating" && "m-2 h-[calc(100svh-1rem)] rounded-2xl border border-neutral-200 shadow-sm",
          variant === "inset" && "m-2 h-[calc(100svh-1rem)] rounded-2xl",
          panelClassName
        )}
      >
        <AnimatedSidebarPanelContext.Provider value={{ collapsed, collapsible, side }}>{children}</AnimatedSidebarPanelContext.Provider>
      </motion.div>
    </motion.aside>
  );
});

export interface AnimatedSidebarTriggerProps extends ButtonHTMLAttributes<HTMLButtonElement> {}

export const AnimatedSidebarTrigger = forwardRef<HTMLButtonElement, AnimatedSidebarTriggerProps>(function AnimatedSidebarTrigger(
  { className, onClick, type = "button", ...props },
  forwardedRef
) {
  const context = useAnimatedSidebar();
  const expanded = context.isMobile ? context.openMobile : context.open;

  return (
    <button
      {...props}
      ref={(node) => {
        context.triggerRef.current = node;
        if (typeof forwardedRef === "function") forwardedRef(node);
        else if (forwardedRef) forwardedRef.current = node;
      }}
      type={type}
      aria-label={props["aria-label"] ?? "Abrir ou recolher o menu"}
      aria-expanded={expanded}
      data-slot="sidebar-trigger"
      data-state={expanded ? "expanded" : "collapsed"}
      onClick={(event) => {
        onClick?.(event);
        if (!event.defaultPrevented) context.toggleSidebar();
      }}
      className={cn(
        "inline-flex size-10 shrink-0 items-center justify-center rounded-xl border-0 bg-transparent text-neutral-500 outline-none",
        "transition-[color,transform] duration-200 hover:text-[var(--accent)] motion-safe:hover:scale-110 motion-reduce:transition-none",
        "focus-visible:text-[var(--accent)] focus-visible:ring-2 focus-visible:ring-[var(--sidebar-focus)] focus-visible:ring-offset-2 focus-visible:ring-offset-white",
        className
      )}
    />
  );
});

export interface AnimatedSidebarCloseProps extends ButtonHTMLAttributes<HTMLButtonElement> {}

export const AnimatedSidebarClose = forwardRef<HTMLButtonElement, AnimatedSidebarCloseProps>(function AnimatedSidebarClose(
  { className, onClick, type = "button", ...props },
  forwardedRef
) {
  const context = useAnimatedSidebar();

  return (
    <button
      {...props}
      ref={forwardedRef}
      type={type}
      aria-label={props["aria-label"] ?? "Fechar menu"}
      onClick={(event) => {
        onClick?.(event);
        if (event.defaultPrevented) return;
        if (context.isMobile) context.setOpenMobile(false);
        else context.setOpen(false);
      }}
      className={cn(
        "inline-flex size-10 shrink-0 items-center justify-center rounded-xl outline-none",
        "focus-visible:ring-2 focus-visible:ring-neutral-400",
        className
      )}
    />
  );
});

export interface AnimatedSidebarRailProps extends ButtonHTMLAttributes<HTMLButtonElement> {}

export const AnimatedSidebarRail = forwardRef<HTMLButtonElement, AnimatedSidebarRailProps>(function AnimatedSidebarRail(
  { className, onClick, type = "button", ...props },
  forwardedRef
) {
  const context = useAnimatedSidebar();
  const panel = useAnimatedSidebarPanel();

  return (
    <button
      {...props}
      ref={forwardedRef}
      type={type}
      data-side={panel.side}
      aria-label={props["aria-label"] ?? "Abrir ou recolher o menu"}
      tabIndex={-1}
      onClick={(event) => {
        onClick?.(event);
        if (!event.defaultPrevented) context.toggleSidebar();
      }}
      className={cn(
        "absolute inset-y-0 z-20 hidden w-4 -translate-x-1/2 outline-none md:block",
        "after:absolute after:inset-y-0 after:left-1/2 after:w-px after:bg-transparent",
        "data-[side=right]:right-0 data-[side=right]:translate-x-1/2 data-[side=left]:left-full",
        className
      )}
    />
  );
});

export interface AnimatedSidebarInsetProps extends HTMLMotionProps<"main"> {}

export const AnimatedSidebarInset = forwardRef<HTMLElement, AnimatedSidebarInsetProps>(function AnimatedSidebarInset(
  { className, ...props },
  forwardedRef
) {
  return (
    <motion.main
      {...props}
      ref={forwardedRef}
      data-slot="sidebar-inset"
      className={cn(
        "relative flex min-h-svh min-w-0 flex-1 flex-col bg-white",
        "md:peer-data-[variant=inset]:m-2 md:peer-data-[variant=inset]:ml-0 md:peer-data-[variant=inset]:rounded-2xl md:peer-data-[variant=inset]:shadow-sm",
        className
      )}
    />
  );
});

export const AnimatedSidebarHeader = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement>>(function AnimatedSidebarHeader(
  { className, ...props },
  forwardedRef
) {
  return <div {...props} ref={forwardedRef} data-slot="sidebar-header" className={cn("flex shrink-0 flex-col gap-2 p-3", className)} />;
});

export const AnimatedSidebarContent = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement>>(function AnimatedSidebarContent(
  { className, ...props },
  forwardedRef
) {
  return (
    <div
      {...props}
      ref={forwardedRef}
      data-slot="sidebar-content"
      className={cn(
        "flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto overflow-x-hidden overscroll-contain px-2 py-2",
        className
      )}
    />
  );
});

export const AnimatedSidebarFooter = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement>>(function AnimatedSidebarFooter(
  { className, ...props },
  forwardedRef
) {
  return (
    <div
      {...props}
      ref={forwardedRef}
      data-slot="sidebar-footer"
      className={cn(
        "flex shrink-0 flex-col gap-2 border-t border-[var(--sidebar-border)] p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]",
        className
      )}
    />
  );
});

export const AnimatedSidebarGroup = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement>>(function AnimatedSidebarGroup(
  { className, ...props },
  forwardedRef
) {
  return <div {...props} ref={forwardedRef} data-slot="sidebar-group" className={cn("flex w-full min-w-0 flex-col py-1.5", className)} />;
});

export const AnimatedSidebarGroupLabel = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement>>(function AnimatedSidebarGroupLabel(
  { children, className, ...props },
  forwardedRef
) {
  const { collapsed } = useAnimatedSidebarPanel();

  return (
    <div
      {...props}
      ref={forwardedRef}
      aria-hidden={collapsed}
      data-slot="sidebar-group-label"
      className={cn(
        "mb-1 flex h-7 items-center overflow-hidden whitespace-nowrap px-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--sidebar-muted)] transition-opacity",
        collapsed ? "opacity-0" : "opacity-100",
        className
      )}
    >
      {children}
    </div>
  );
});

export const AnimatedSidebarGroupContent = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement>>(function AnimatedSidebarGroupContent(
  { className, ...props },
  forwardedRef
) {
  return <div {...props} ref={forwardedRef} data-slot="sidebar-group-content" className={cn("w-full min-w-0", className)} />;
});

export const AnimatedSidebarMenu = forwardRef<HTMLUListElement, HTMLAttributes<HTMLUListElement>>(function AnimatedSidebarMenu(
  { children, className, ...props },
  forwardedRef
) {
  return (
    <ul
      {...props}
      ref={forwardedRef}
      data-slot="sidebar-menu"
      // Aberta: 6px entre os itens (pedido de 2026-10-14); recolhida: 2px.
      className={cn("flex w-full min-w-0 list-none flex-col gap-1.5 group-data-[state=collapsed]/sidebar:gap-0.5", className)}
    >
      {children}
    </ul>
  );
});

export const AnimatedSidebarMenuItem = forwardRef<HTMLLIElement, HTMLMotionProps<"li">>(function AnimatedSidebarMenuItem(
  { className, ...props },
  forwardedRef
) {
  return (
    <motion.li
      {...props}
      ref={forwardedRef}
      layout="position"
      transition={SPRING_LAYOUT}
      data-slot="sidebar-menu-item"
      className={cn("relative", className)}
    />
  );
});

export interface AnimatedSidebarMenuSubProps extends Omit<HTMLMotionProps<"ul">, "children"> {
  open: boolean;
  children?: ReactNode;
}

export const AnimatedSidebarMenuSub = forwardRef<HTMLUListElement, AnimatedSidebarMenuSubProps>(function AnimatedSidebarMenuSub(
  { open, children, className, ...props },
  forwardedRef
) {
  const context = useAnimatedSidebar();
  const panel = useAnimatedSidebarPanel();

  return (
    <AnimatePresence initial={false} mode="popLayout">
      {open && !panel.collapsed ? (
        <motion.ul
          {...props}
          ref={forwardedRef}
          key="sidebar-submenu"
          variants={context.reduce ? undefined : SUBMENU_VARIANTS}
          initial={context.reduce ? false : "closed"}
          animate={context.reduce ? { opacity: 1 } : "open"}
          exit={context.reduce ? { opacity: 0 } : "closed"}
          transition={context.reduce ? { duration: 0.12 } : undefined}
          data-slot="sidebar-menu-sub"
          className={cn("relative ml-5 mt-1 flex min-w-0 flex-col gap-1 border-l border-[var(--sidebar-line)] pl-3", className)}
        >
          {children}
        </motion.ul>
      ) : null}
    </AnimatePresence>
  );
});

export const AnimatedSidebarMenuSubItem = forwardRef<HTMLLIElement, HTMLMotionProps<"li">>(function AnimatedSidebarMenuSubItem(
  { className, ...props },
  forwardedRef
) {
  return (
    <motion.li
      {...props}
      ref={forwardedRef}
      variants={SUBMENU_ITEM_VARIANTS}
      data-slot="sidebar-menu-sub-item"
      className={cn("relative min-w-0", className)}
    />
  );
});

export interface AnimatedSidebarMenuSubButtonProps {
  children: ReactNode;
  icon?: ReactNode;
  href?: string;
  isActive?: boolean;
  disabled?: boolean;
  closeOnSelect?: boolean;
  target?: "_blank" | "_self" | "_parent" | "_top";
  rel?: string;
  onSelect?: () => void;
  className?: string;
}

export function AnimatedSidebarMenuSubButton({
  children,
  icon,
  href,
  isActive = false,
  disabled = false,
  closeOnSelect = true,
  target,
  rel,
  onSelect,
  className,
}: AnimatedSidebarMenuSubButtonProps) {
  const context = useAnimatedSidebar();

  const select = (event: React.MouseEvent<HTMLAnchorElement | HTMLButtonElement>) => {
    if (disabled) {
      event.preventDefault();
      return;
    }
    onSelect?.();
    if (context.isMobile && closeOnSelect) context.setOpenMobile(false);
  };

  // O trecho azul sobre a linha do submenu identifica só a página ativa.
  const content = (
    <>
      {isActive && !disabled && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -left-[13px] inset-y-1 w-[2px] rounded-full bg-[var(--sidebar-active-text)]"
        />
      )}
      {icon ? (
        <span
          aria-hidden="true"
          className="grid size-4 shrink-0 place-items-center"
        >
          {icon}
        </span>
      ) : null}
      <span className="min-w-0 flex-1 truncate">{children}</span>
    </>
  );

  const interactiveClassName = cn(
    "group/sidebar-sub-button relative flex min-h-8 w-full min-w-0 items-center gap-2 rounded-md px-2.5 text-left text-[13px] outline-none",
    "text-[var(--sidebar-sub-text)] transition-colors duration-200",
    !disabled && "focus-visible:text-[var(--sidebar-active-text)]",
    "focus-visible:ring-2 focus-visible:ring-[var(--sidebar-focus)]",
    isActive &&
      "font-semibold text-[var(--sidebar-active-text)]",
    disabled && "cursor-not-allowed opacity-40",
    className
  );

  return (
    <>
      {href ? (
        <MotionLink
          href={href}
          target={target}
          rel={rel ?? (target === "_blank" ? "noreferrer noopener" : undefined)}
          aria-current={isActive ? "page" : undefined}
          aria-disabled={disabled || undefined}
          tabIndex={disabled ? -1 : undefined}
          onClick={select}
          whileTap={context.reduce || disabled ? undefined : { scale: 0.98 }}
          transition={SPRING_PRESS}
          className={interactiveClassName}
        >
          {content}
        </MotionLink>
      ) : (
        <motion.button
          type="button"
          disabled={disabled}
          aria-current={isActive ? "page" : undefined}
          onClick={select}
          whileTap={context.reduce || disabled ? undefined : { scale: 0.98 }}
          transition={SPRING_PRESS}
          className={interactiveClassName}
        >
          {content}
        </motion.button>
      )}
    </>
  );
}

export interface AnimatedSidebarMenuButtonProps {
  children: ReactNode;
  icon?: ReactNode;
  badge?: ReactNode;
  href?: string;
  isActive?: boolean;
  ariaExpanded?: boolean;
  disabled?: boolean;
  closeOnSelect?: boolean;
  target?: "_blank" | "_self" | "_parent" | "_top";
  rel?: string;
  title?: string;
  onSelect?: () => void;
  className?: string;
}

export function AnimatedSidebarMenuButton({
  children,
  icon,
  badge,
  href,
  isActive = false,
  ariaExpanded,
  disabled = false,
  closeOnSelect,
  target,
  rel,
  title,
  onSelect,
  className,
}: AnimatedSidebarMenuButtonProps) {
  const context = useAnimatedSidebar();
  const panel = useAnimatedSidebarPanel();
  const textLabel = typeof children === "string" ? children : undefined;
  const canHighlight = !disabled && (Boolean(href) || ariaExpanded !== undefined);

  const select = (event: React.MouseEvent<HTMLAnchorElement | HTMLButtonElement>) => {
    if (disabled) {
      event.preventDefault();
      return;
    }
    onSelect?.();
    const shouldCloseOnSelect = closeOnSelect ?? ariaExpanded === undefined;
    if (context.isMobile && shouldCloseOnSelect) {
      context.setOpenMobile(false);
    }
    // A submenu cannot render in the icon rail, so opening one from there
    // leaves its children unreachable. Selecting a group unfolds the panel
    // that is about to hold it.
    if (ariaExpanded !== undefined && panel.collapsed && !context.isMobile) {
      context.setOpen(true);
    }
  };

  const content = (
    <>
      {icon ? (
        <span
          aria-hidden="true"
          className={cn(
            "relative z-10 grid size-[18px] shrink-0 place-items-center transition-colors duration-200 motion-reduce:transition-none",
            isActive && "text-[var(--sidebar-active-text)]",
            canHighlight &&
              "group-focus-visible/sidebar-menu-button:text-[var(--sidebar-active-text)]"
          )}
        >
          {icon}
        </span>
      ) : null}
      {/* Recolhida, o contador vira um ponto no canto do ícone. */}
      {badge && panel.collapsed ? (
        <span aria-hidden="true" className="absolute right-[13px] top-1.5 z-10 size-2 rounded-full bg-[var(--sidebar-badge-bg)] ring-2 ring-[var(--sidebar-bg)]" />
      ) : null}
      <motion.span
        initial={false}
        animate={{
          opacity: panel.collapsed ? 0 : 1,
          x: panel.collapsed ? -4 : 0,
        }}
        transition={context.reduce ? REDUCED_TRANSITION : panel.collapsed ? LABEL_EXIT_TRANSITION : LABEL_ENTER_TRANSITION}
        aria-hidden={panel.collapsed}
        // Recolhida: o texto (invisível) sai do fluxo para o ícone ficar no
        // centro do trilho, alinhado com o quadrado da empresa e o avatar.
        className={cn("relative z-10 min-w-0 flex-1 truncate", panel.collapsed && "pointer-events-none absolute w-0 overflow-hidden")}
      >
        <span
          className={cn(
            "block truncate transition-colors duration-200 motion-reduce:transition-none",
            !panel.collapsed && isActive && "text-[var(--sidebar-active-text)]",
            !panel.collapsed && canHighlight &&
              "group-focus-visible/sidebar-menu-button:text-[var(--sidebar-active-text)]"
          )}
        >
          {children}
        </span>
      </motion.span>
      {badge && !panel.collapsed ? <span className="relative z-10 shrink-0">{badge}</span> : null}
      {ariaExpanded !== undefined ? (
        <motion.span
          aria-hidden="true"
          initial={false}
          animate={{
            opacity: panel.collapsed ? 0 : 1,
            rotate: ariaExpanded ? 90 : 0,
            x: panel.collapsed ? 4 : 0,
          }}
          transition={context.reduce ? { duration: 0 } : SPRING_LAYOUT}
          className={cn("relative z-10 -ml-2.5 grid size-3.5 shrink-0 place-items-center text-[var(--sidebar-icon-muted)]", panel.collapsed && "hidden")}
        >
          <ChevronRight className="size-3.5" />
        </motion.span>
      ) : null}
    </>
  );

  const interactiveClassName = cn(
    "group/sidebar-menu-button relative flex min-h-9 w-full min-w-0 items-center gap-2.5 overflow-hidden rounded-lg pl-3 pr-2 text-left text-sm font-medium outline-none",
    panel.collapsed && "justify-center gap-0 px-0",
    "text-[var(--sidebar-text)] transition-colors duration-200",
    "focus-visible:ring-2 focus-visible:ring-[var(--sidebar-focus)]",
    // A rota atual fica em azul, no tamanho normal (pedido de 2026-10-21: o
    // item ativo não aumenta, com a barra aberta ou recolhida).
    isActive && "font-semibold text-[var(--sidebar-active-text)]",
    disabled && "cursor-not-allowed opacity-40",
    className
  );

  // O nome recolhido permanece acessível sem abrir uma dica ao passar o mouse.
  const accessibleLabel = panel.collapsed ? title ?? textLabel : undefined;

  return href ? (
    <MotionLink
      href={href}
      target={target}
      rel={rel ?? (target === "_blank" ? "noreferrer noopener" : undefined)}
      aria-current={isActive ? "page" : undefined}
      aria-expanded={ariaExpanded}
      aria-disabled={disabled || undefined}
      aria-label={accessibleLabel}
      tabIndex={disabled ? -1 : undefined}
      onClick={select}
      whileTap={context.reduce || disabled ? undefined : { scale: 0.98 }}
      transition={SPRING_PRESS}
      className={interactiveClassName}
    >
      {content}
    </MotionLink>
  ) : (
    <motion.button
      type="button"
      disabled={disabled}
      aria-current={isActive ? "page" : undefined}
      aria-expanded={ariaExpanded}
      aria-label={accessibleLabel}
      onClick={select}
      whileTap={context.reduce || disabled ? undefined : { scale: 0.98 }}
      transition={SPRING_PRESS}
      className={interactiveClassName}
    >
      {content}
    </motion.button>
  );
}

export default AnimatedSidebar;
