// Verificação isolada de componentes reais; não usa autenticação nem banco.
import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { OpenTabsProvider, EmbeddedWorkspaceProvider, useWorkTabs } from "@/components/layout/WorkTabsProvider";
import { TabWorkspace } from "@/components/layout/TabWindows";
import { OpenWindowsButton } from "@/components/layout/WindowSwitcher";
import { EmbeddedTabBridge } from "@/components/layout/EmbeddedTabBridge";
import { UnsavedChangesProvider } from "@/components/layout/UnsavedChanges";
import { TopNav } from "@/components/layout/TopNav";
import { ListFilterDialog } from "@/components/ui/redesign/ListFilterDialog";
import { FilterBar } from "@/components/ui/redesign/FilterBar";
import { CadastroJanela } from "@/components/ui/redesign/CadastroJanela";
import { railModules } from "@/lib/navigation/railNavigation";
import { RAIL_MODULES, type RailModule } from "@/lib/config/supplyModules";

// Telas de teste com nomes do Supply (Produtos e Pedidos de compra ainda não
// existem de verdade): o cadastro real ganha estas rotas, o teste só muda o
// conteúdo das páginas.
const TEST_REGISTRY: RailModule[] = RAIL_MODULES.map((m) =>
  m.id === "cadastros" ? { ...m, links: [{ id: "produtos", name: "Produtos", href: "/produtos", roles: m.roles }] }
  : m.id === "compras" ? { ...m, links: [{ id: "pedidos", name: "Pedidos de compra", href: "/compras/pedidos", roles: m.roles }] }
  : m);
const modules = railModules({ role: "ADMIN" }, TEST_REGISTRY);
const testWindow = window as Window & { workspace?: ReturnType<typeof useWorkTabs>; results?: unknown };
const embedded = window.parent !== window;
function Content() {
  const path = usePathname();
  const [name, setName] = useState("");
  const [done, setDone] = useState(false);
  if (path === "/compras/pedidos/novo") return <div className="shell-cadastro-page"><CadastroJanela title="Novo pedido de compra" onClose={() => history.back()} content={<form><label>Fornecedor <input aria-label="Fornecedor" /></label></form>} /></div>;
  return <div className="fin-content">
    <h1>{path}</h1>
    {path === "/produtos" ? <>
      <ListFilterDialog title="Produtos">
        <FilterBar gate searchPlaceholder="Nome" display={{ key: "status", options: [{ value: "ativos", label: "Ativos" }, { value: "todos", label: "Todos" }] }} />
      </ListFilterDialog>
      <Link href="/produtos/novo" data-new-record>Novo produto</Link>
    </> : <>
      <form onSubmit={(event) => event.preventDefault()}><input aria-label="Nome" value={name} onChange={(event) => setName(event.target.value)} /><input type="file" aria-label="Anexo" /></form>
      <button data-start-process onClick={() => void fetch("/fixture-background").then(() => setDone(true))}>Iniciar processo</button>
      <output data-process-result>{done ? "concluído" : "aguardando"}</output>
      <button data-child-dialog onClick={() => document.querySelector<HTMLDialogElement>("[data-process-dialog]")?.showModal()}>Abrir diálogo</button>
      <dialog data-process-dialog>Processo em andamento</dialog>
      <Link href="/compras/pedidos" data-cross-tab>Vagas</Link>
      {/* Como o "Ver ficha" da Admissão: abre a ficha em janela sobre esta tela. */}
      <Link href="/produtos/2b0c2a8e-1d2f-4c3b-9a8e-0f1e2d3c4b5a/editar" data-ficha-link data-stay-in-tab>Ver ficha</Link>
    </>}
  </div>;
}
function Workspace() {
  testWindow.workspace = useWorkTabs();
  const pathname = usePathname();
  return <div className="fin-shell fin-shell--redesign fin-shell--menu-page fin-shell--topnav" style={{ height: "100svh" }}>
    <div className="fin-main" data-slot="sidebar-inset" style={{ height: "100%" }}>
      {/* Como no TopHeader: foto na ponta esquerda, atalhos na direita (2026-10-30). */}
      <TopNav modules={modules} pathname={pathname} search="" counts={{}} dots={{}} start={<button type="button" className="shell-topbar__account" data-topbar-account>GM</button>} end={<OpenWindowsButton />} />
      <TabWorkspace><div className="shell-home">Início</div></TabWorkspace>
    </div>
  </div>;
}
createRoot(document.getElementById("root")!).render(embedded ? (
  <UnsavedChangesProvider><EmbeddedWorkspaceProvider><div className="fin-shell fin-shell--redesign fin-shell--menu-page" style={{ height: "100svh" }}><main className="fin-main" data-slot="sidebar-inset"><Content /><EmbeddedTabBridge modules={modules} /></main></div></EmbeddedWorkspaceProvider></UnsavedChangesProvider>
) : <UnsavedChangesProvider><OpenTabsProvider modules={modules} storageKey="supply:open-tabs:fixture" signedInAt="login-1"><Workspace /></OpenTabsProvider></UnsavedChangesProvider>);

const wait = (ms = 50) => new Promise((resolve) => setTimeout(resolve, ms));
async function until(predicate: () => unknown, label: string) {
  for (let n = 0; n < 160; n++) { if (predicate()) return; await wait(); }
  throw new Error(`Tempo excedido: ${label}`);
}
const checks: string[] = [];
function check(value: unknown, label: string) { if (!value) throw new Error(label); checks.push(label); }
function frame(id: string) { return document.querySelector<HTMLIFrameElement>(`[data-work-tab="${id}"] iframe`)!; }
function click(root: Document, selector: string) { const target = root.querySelector<HTMLElement>(selector); if (!target) throw new Error(`Elemento ausente: ${selector}`); target.click(); }
function type(input: HTMLInputElement, value: string) {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
}
if (!embedded) void (async () => {
  await until(() => testWindow.workspace?.ready && frame("novidades")?.contentDocument?.querySelector("h1"), "abertura automática do Supply News");
  check(testWindow.workspace!.state.activeId === "novidades", "Supply News abre ao entrar");
  check(!document.querySelector('[data-topnav-module="novidades"]'), "Supply News não tem menu para reabrir");
  check(document.querySelector("[data-topnav-module=\"inicio\"]")?.textContent?.includes("Início"), "Início no grupo fixo");
  {
    // Foto no canto esquerdo, atalhos no direito e os módulos no centro da barra.
    const bar = document.querySelector(".shell-topnav")!.getBoundingClientRect();
    const account = document.querySelector("[data-topbar-account]")!.getBoundingClientRect();
    const windows = document.querySelector("[data-open-windows]")!.getBoundingClientRect();
    const list = document.querySelector(".shell-topnav__list")!.getBoundingClientRect();
    check(account.left - bar.left <= 20 && bar.right - windows.right <= 20, "foto no canto esquerdo e atalhos no direito da barra de módulos");
    check(account.right <= list.left && list.right <= windows.left, "módulos entre a foto e os atalhos, sem sobrepor");
  }
  click(document, '[aria-label="Fechar Supply News"]'); await wait();
  check(!testWindow.workspace!.navigate("/novidades"), "Supply News fechado fica bloqueado até novo login");
  testWindow.workspace!.navigate("/produtos");
  // Lista padrão (2026-10-28): abre sem dados e sem janela; a barra tem o
  // Exibir e a lupa, e nada é consultado antes de aplicar.
  await until(() => frame("produtos")?.contentDocument?.querySelector("[data-list-filter] [data-display-select]"), "barra de filtros da lista");
  const list = frame("produtos").contentDocument!;
  check(!list.querySelector("dialog[open]"), "lista abre sem janela de filtro por cima");
  // A barra reinicia o rascunho num efeito logo depois de montar
  // (ListFilterDialog): espera a tela assentar antes de escolher, como uma pessoa.
  await wait(300);
  const select = list.querySelector<HTMLSelectElement>("[data-display-select]")!;
  select.value = "ativos"; select.dispatchEvent(new Event("change", { bubbles: true })); await wait();
  check(!frame("produtos").contentWindow!.location.search.includes("status="), "seleção de filtro não navega antes de aplicar");
  click(list, "[data-apply-list-filter]");
  await until(() => frame("produtos").contentWindow!.location.search.includes("status=ativos"), "aplicar filtro");
  check(true, "aplicar filtro consulta a lista");
  click(list, "[data-new-record]");
  await until(() => frame("produtos").contentDocument?.querySelector('[aria-label="Nome"]'), "novo produto");
  const editor = frame("produtos"); const doc = editor.contentDocument!;
  type(doc.querySelector<HTMLInputElement>('[aria-label="Nome"]')!, "Cadastro em andamento");
  const files = new DataTransfer(); files.items.add(new File(["anexo"], "documento.txt"));
  doc.querySelector<HTMLInputElement>('input[type="file"]')!.files = files.files;
  doc.querySelector<HTMLInputElement>('input[type="file"]')!.dispatchEvent(new Event("change", { bubbles: true }));
  click(doc, "[data-start-process]"); click(doc, "[data-child-dialog]");
  await until(() => testWindow.workspace?.frames.some((item) => item.id === "produtos" && item.dirty), "estado alterado comunicado à moldura");
  testWindow.workspace!.navigate("/compras/pedidos/novo");
  // Cadastros em janela (2026-10-28): a novo pedido abre na janela de cadastro
  // DENTRO da aba (não sobre o sistema inteiro).
  await until(() => frame("pedidos")?.contentDocument?.querySelector("[data-record-dialog][open]"), "novo pedido em janela de cadastro");
  const jobDoc = frame("pedidos").contentDocument!;
  check(!document.querySelector("dialog[open]"), "janela da novo pedido abre dentro da aba, não sobre o sistema");
  const bounds = jobDoc.querySelector("[data-record-dialog]")!.getBoundingClientRect();
  check(bounds.left >= 0 && bounds.right <= frame("pedidos").clientWidth + 1, "janela da novo pedido cabe na área da aba");
  await until(() => doc.querySelector("[data-process-result]")?.textContent === "concluído", "processo continua em segundo plano");
  testWindow.workspace!.activate("produtos"); await wait();
  check(frame("produtos") === editor, "trocar abas mantém o documento original");
  check(doc.querySelector<HTMLInputElement>('[aria-label="Nome"]')?.value === "Cadastro em andamento", "campos preenchidos preservados");
  check(doc.querySelector<HTMLInputElement>('input[type="file"]')?.files?.[0]?.name === "documento.txt", "anexo preservado ao trocar de aba");
  check(Boolean(doc.querySelector("dialog[open]")), "diálogo da aba não impede usar outra aba");
  doc.querySelector<HTMLDialogElement>("dialog[open]")!.close();
  testWindow.workspace!.close("produtos"); await wait();
  check(Boolean(document.querySelector("dialog[open]")), "fechar aba com alteração pede confirmação");
  click(document, "dialog[open] button"); await wait();
  check(frame("produtos") === editor, "cancelar fechamento preserva o cadastro");
  testWindow.workspace!.activate("pedidos"); await wait();
  testWindow.workspace!.navigate("/produtos"); await wait();
  check(doc.querySelector<HTMLInputElement>('[aria-label="Nome"]')?.value === "Cadastro em andamento", "clicar no menu de uma tela aberta retoma seu processo");

  // ---- Janelas como as de um navegador (2026-10-29) ----
  const ws = () => testWindow.workspace!.windows;
  const winOf = (tabId: string) => Object.values(ws().windows).find((w) => w.tabIds.includes(tabId))!;
  const win = (tabId: string) => document.querySelector<HTMLElement>(`[data-window-id="${winOf(tabId).id}"]`)!;
  const page = (tabId: string) => document.querySelector<HTMLElement>(`[data-work-tab="${tabId}"]`)!;
  const modeOf = (tabId: string) => winOf(tabId).mode;
  const area = document.querySelector<HTMLElement>("[data-tab-workspace]")!.getBoundingClientRect();
  check(!document.querySelector(".shell-tabs__maximize"), "sem o maximizar antigo que escondia a barra de menus");
  check([...document.querySelectorAll(".shell-tabs")].every((strip) => strip.closest(".shell-window")), "as abas ficam dentro da janela, não fixas embaixo do menu");
  testWindow.workspace!.activate("pedidos"); await wait();
  check(Object.keys(ws().windows).length === 1 && winOf("pedidos") === winOf("produtos"), "todas as abas começam numa janela só");
  const controls = [...win("pedidos").querySelectorAll(".shell-window__controls button")].map((b) => b.getAttribute("aria-label"));
  check(controls.join(",") === "Restaurar,Fechar janela" && !document.querySelector('[aria-label="Dividir a tela"]'), "na linha das abas só maximizar/restaurar e fechar (sem botão de dividir)");
  const crumbs = () => [...win("pedidos").querySelectorAll(".shell-window__crumb")].map((node) => node.textContent);
  check(crumbs().join(" › ") === "Compras › Pedidos de compra › Novo cadastro", "trilha mostra módulo › tela › subpágina");
  check(win("pedidos").querySelector<HTMLButtonElement>('[aria-label="Voltar"]')!.disabled, "Voltar desativado sem página anterior");
  click(win("pedidos") as unknown as Document, "button.shell-window__crumb");
  await until(() => frame("pedidos").contentWindow!.location.pathname === "/compras/pedidos", "trilha navega dentro da janela");
  await until(() => !win("pedidos").querySelector<HTMLButtonElement>('[aria-label="Voltar"]')!.disabled, "Voltar ativado");
  // "Ver ficha" (como na Admissão): a ficha abre em janela sobre a tela atual,
  // sem abrir nem trocar de aba.
  const tabsBefore = testWindow.workspace!.state.tabs.map((t) => t.id).join(",");
  click(frame("pedidos").contentDocument!, "[data-ficha-link]"); await wait(300);
  check(frame("pedidos").contentWindow!.location.pathname.startsWith("/produtos/") && testWindow.workspace!.state.activeId === "pedidos" && testWindow.workspace!.state.tabs.map((t) => t.id).join(",") === tabsBefore, "\"Ver ficha\" abre a ficha sobre a tela atual, sem trocar de aba");
  check(winOf("pedidos").activeTabId === "pedidos" && crumbs().join(" › ") === "Compras › Pedidos de compra", "com a ficha aberta, a janela continua na tela de origem");
  frame("pedidos").contentWindow!.history.back();
  await until(() => frame("pedidos").contentWindow!.location.pathname === "/compras/pedidos", "fechar a ficha volta à tela de origem");
  click(win("pedidos") as unknown as Document, '[aria-label="Voltar"]');
  await until(() => frame("pedidos").contentWindow!.location.pathname === "/compras/pedidos/novo", "Voltar retorna à página anterior da janela");
  check(true, "Voltar volta só a aba (não o navegador)");
  // Meia tela sem botão: a aba sai para outra janela (o mesmo que arrastá-la
  // para fora — testado com mouse real) e cada janela encaixa numa metade (o
  // mesmo que arrastar até a borda).
  testWindow.workspace!.windowAction(winOf("pedidos").id, { type: "move-tab", tabId: "pedidos", to: { rect: { x: 40, y: 40, w: 600, h: 400 } } }); await wait();
  testWindow.workspace!.windowAction(winOf("pedidos").id, { type: "snap", mode: "right" }); await wait();
  testWindow.workspace!.windowAction(winOf("produtos").id, { type: "snap", mode: "left" }); await wait();
  check(winOf("pedidos") !== winOf("produtos") && modeOf("produtos") === "left" && modeOf("pedidos") === "right", "aba em outra janela e as duas encaixadas uma em cada metade");
  const leftPage = page("produtos").getBoundingClientRect(); const rightPage = page("pedidos").getBoundingClientRect();
  check(!page("produtos").hidden && !page("pedidos").hidden && Math.abs(leftPage.right - area.left - area.width / 2) < 3 && Math.abs(rightPage.left - area.left - area.width / 2) < 3, "as duas páginas visíveis meio a meio");
  check(frame("produtos") === editor && doc.querySelector<HTMLInputElement>('[aria-label="Nome"]')?.value === "Cadastro em andamento", "mudar de janela ou de metade não recarrega a página");
  testWindow.workspace!.windowAction(winOf("pedidos").id, { type: "move-tab", tabId: "pedidos", to: { windowId: winOf("produtos").id } }); await wait();
  testWindow.workspace!.windowAction(winOf("pedidos").id, { type: "toggle-max" }); await wait();
  check(Object.keys(ws().windows).length === 1 && modeOf("pedidos") === "max", "devolver a aba junta as duas na mesma janela");
  click(win("pedidos") as unknown as Document, '[aria-label="Restaurar"]'); await wait();
  const restored = win("pedidos").getBoundingClientRect();
  const edges = document.querySelectorAll(`[data-window-edges="${winOf("pedidos").id}"] .shell-window__edge`).length;
  check(modeOf("pedidos") === "free" && restored.width < area.width && edges === 8, "restaurar encolhe a janela inteira (abas inclusive), com bordas de redimensionar");
  check(win("pedidos").querySelector(".shell-window__tabs") !== null && win("pedidos").querySelector(".shell-window__tabs")!.getBoundingClientRect().width < area.width, "a linha das abas encolhe junto com a janela");
  const behind = document.elementFromPoint(area.left + 6, area.top + 6);
  check(Boolean(behind?.closest(".shell-desktop")) && document.querySelector(".shell-desktop__word")?.textContent === "Supply", "atrás da janela restaurada aparece o fundo \"Supply\" do Início");
  // Janela de cadastro dentro de uma janela pequena: com um tamanho grande já
  // salvo, o cadastro encolhe para caber, sem sair da borda nem cortar dados.
  localStorage.setItem("supply:record-size:v2", JSON.stringify({ x: 300, y: 40, w: 1100, h: 700, max: false }));
  testWindow.workspace!.go("pedidos", "/compras/pedidos");
  await until(() => frame("pedidos").contentWindow!.location.pathname === "/compras/pedidos", "sair do cadastro");
  testWindow.workspace!.go("pedidos", "/compras/pedidos/novo");
  await until(() => frame("pedidos").contentDocument?.querySelector("[data-record-dialog][open]"), "cadastro reaberto");
  testWindow.workspace!.windowAction(winOf("pedidos").id, { type: "free", rect: { x: 20, y: 20, w: 760, h: 520 } }); await wait(300);
  const small = frame("pedidos");
  const dialogBox = small.contentDocument!.querySelector<HTMLElement>("[data-record-dialog]")!;
  const box = dialogBox.getBoundingClientRect();
  check(box.left >= 0 && box.top >= 0 && box.right <= small.clientWidth + 1 && box.bottom <= small.clientHeight + 1, "cadastro cabe inteiro na janela pequena (sem sair da borda)");
  check(dialogBox.scrollWidth <= dialogBox.clientWidth + 1, "cadastro na janela pequena sem rolagem lateral (dados não cortados)");
  localStorage.removeItem("supply:record-size:v2");
  win("pedidos").querySelector(".shell-window__title")!.dispatchEvent(new MouseEvent("dblclick", { bubbles: true })); await wait();
  check(modeOf("pedidos") === "max", "dois cliques na linha das abas maximizam");
  window.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", altKey: true, shiftKey: true, bubbles: true })); await wait();
  check(modeOf("pedidos") === "right", "Alt+Shift+→ encaixa a janela na metade direita");
  const topnav = document.querySelector<HTMLElement>(".shell-topnav")!;
  check(topnav.offsetHeight > 0 && topnav.getBoundingClientRect().bottom <= area.top, "barra de menus fixa, acima das janelas");
  testWindow.workspace!.activate("produtos"); await wait();
  click(win("produtos") as unknown as Document, '[aria-label="Recarregar"]'); await wait();
  check(document.querySelector("dialog[open]")?.textContent?.includes("Recarregar sem salvar?"), "recarregar com alteração não salva pede confirmação");
  click(document, "dialog[open] button"); await wait();
  check(frame("produtos") === editor && doc.querySelector<HTMLInputElement>('[aria-label="Nome"]')?.value === "Cadastro em andamento", "cancelar mantém o trabalho na janela");
  // Janelas abertas (2026-10-30): contador na barra fixa e lista para chegar à de baixo.
  const counter = document.querySelector<HTMLButtonElement>("[data-open-windows] button")!;
  check(counter.querySelector(".shell-windows__count")?.textContent === String(testWindow.workspace!.state.tabs.length), "contador mostra quantas abas estão abertas");
  counter.click(); await wait();
  const listed = [...document.querySelectorAll<HTMLButtonElement>(".shell-windows__item")];
  check(listed.length === testWindow.workspace!.state.tabs.length, "a lista de janelas abertas mostra todas as abas");
  const other = testWindow.workspace!.state.activeId === "pedidos" ? "Produtos" : "Pedidos de compra";
  listed.find((b) => b.textContent?.includes(other))!.click(); await wait();
  check(testWindow.workspace!.state.tabs.find((t) => t.id === testWindow.workspace!.state.activeId)?.label === other && !document.querySelector(".shell-windows__panel"), "clicar na lista leva à aba escolhida e fecha a lista");
  // Alt+Q (como o Alt+Tab): segura Alt, toca Q, solta Alt.
  const beforeSwitch = testWindow.workspace!.state.activeId;
  window.dispatchEvent(new KeyboardEvent("keydown", { key: "q", code: "KeyQ", altKey: true, bubbles: true })); await wait();
  check(document.querySelectorAll("[data-window-switcher] .shell-switcher__item").length >= 2 && document.querySelector('[data-window-switcher] [aria-current="true"]') !== null, "Alt+Q mostra o alternador com a próxima já marcada");
  window.dispatchEvent(new KeyboardEvent("keyup", { key: "Alt", code: "AltLeft", bubbles: true })); await wait();
  check(!document.querySelector("[data-window-switcher]") && testWindow.workspace!.state.activeId !== beforeSwitch, "soltar o Alt vai para a escolhida");
  window.dispatchEvent(new KeyboardEvent("keydown", { key: "q", code: "KeyQ", altKey: true, bubbles: true })); await wait();
  window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); await wait();
  check(!document.querySelector("[data-window-switcher]"), "Esc cancela o alternador");
  const savedWindows = sessionStorage.getItem("supply:open-tabs:fixture:windows:v2") ?? "";
  check(savedWindows.includes('"tabIds"') && !savedWindows.includes("Cadastro em andamento") && !savedWindows.includes("/recrutamento"), "sessão guarda só janelas, abas, modo e posição");
  check(!sessionStorage.getItem("supply:open-tabs:fixture")?.includes("Cadastro em andamento"), "rascunhos e anexos não são gravados no storage");
  const tab = document.querySelector(".shell-tab")!.getBoundingClientRect();
  check(tab.height === 30 && tab.width <= 180, "abas compactas de até 180 por 30 px");
  testWindow.workspace!.closeAll(); await wait();
  check(Boolean(document.querySelector("dialog[open]")), "limpar abas confirma trabalhos pendentes");
  const buttons = document.querySelectorAll<HTMLButtonElement>("dialog[open] button"); buttons[buttons.length - 1].click(); await wait();
  check(document.querySelectorAll("iframe").length === 0, "confirmar fechamento libera as áreas de trabalho");
  testWindow.results = { passed: true, checks };
})().catch((error: Error) => { testWindow.results = { passed: false, checks, error: error.message, parent: location.href, frames: testWindow.workspace?.frames, documents: [...document.querySelectorAll("iframe")].map((node) => ({ href: node.contentWindow?.location.href, dialog: node.contentDocument?.querySelector("dialog[open]")?.textContent, body: node.contentDocument?.body.innerHTML.slice(0, 300) })) }; });
