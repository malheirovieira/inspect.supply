// Barra de salvar única de Configurações (redesign, seção 1.3) — partes
// puras, testadas em tests/unit/settingsSave.test.ts.

// Valores mudaram em relação aos salvos? (objetos simples de formulário)
export function hasChanges<T>(values: T, saved: T): boolean {
  return JSON.stringify(values) !== JSON.stringify(saved);
}

export type SaveEntry = { id: string; dirty: boolean; save: () => Promise<boolean> };

// Salva, em ordem, só as seções alteradas (cada uma usa a action que já
// existia). Uma que falha não impede as outras; a tela mostra o erro na
// seção dela e ela continua "alterada".
export async function saveDirtyEntries(entries: SaveEntry[]): Promise<{ saved: string[]; failed: string[] }> {
  const saved: string[] = [];
  const failed: string[] = [];
  for (const entry of entries) {
    if (!entry.dirty) continue;
    let ok = false;
    try {
      ok = await entry.save();
    } catch {
      ok = false;
    }
    (ok ? saved : failed).push(entry.id);
  }
  return { saved, failed };
}

// Faixa "Configuração inicial" (seção 1.2): cookie POR USUÁRIO de "Ocultar".
export function setupBandCookie(userId: string): string {
  return `rx_setup_band_hidden_${userId}`;
}
