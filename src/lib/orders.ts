// Customer-side order helpers: preference pricing and the device-local record of
// recent orders (order reference + collection code), so a customer can find their
// code again after paying. Nothing here is trusted by the server: prices and
// preferences are re-validated by the database when the order is created.

export type ProductOptionChoice = { id: string; label: string; price?: number };
export type ProductOptionGroup = { id: string; label: string; required?: boolean; multi?: boolean; choices: ProductOptionChoice[] };
export type OptionSelection = Record<string, string | string[]>;

export function parseOptionGroups(value: unknown): ProductOptionGroup[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((raw) => {
    if (!raw || typeof raw !== "object") return [];
    const g = raw as Record<string, unknown>;
    const choices = Array.isArray(g.choices) ? g.choices.flatMap((c) => {
      if (!c || typeof c !== "object") return [];
      const choice = c as Record<string, unknown>;
      if (typeof choice.id !== "string" || typeof choice.label !== "string") return [];
      return [{ id: choice.id, label: choice.label, price: Math.max(0, Number(choice.price) || 0) }];
    }) : [];
    if (typeof g.id !== "string" || typeof g.label !== "string" || !choices.length) return [];
    return [{ id: g.id, label: g.label, required: Boolean(g.required), multi: Boolean(g.multi), choices }];
  });
}

export function selectedIds(selection: OptionSelection | undefined, groupId: string): string[] {
  const v = selection?.[groupId];
  return Array.isArray(v) ? v : v ? [v] : [];
}

export function optionExtra(groups: ProductOptionGroup[] | undefined, selection: OptionSelection | undefined) {
  return (groups || []).reduce((sum, g) => sum + selectedIds(selection, g.id).reduce((s, id) => s + (g.choices.find((c) => c.id === id)?.price || 0), 0), 0);
}

export function optionSummary(groups: ProductOptionGroup[] | undefined, selection: OptionSelection | undefined) {
  return (groups || []).flatMap((g) => selectedIds(selection, g.id).map((id) => g.choices.find((c) => c.id === id)?.label).filter(Boolean) as string[]).join(" · ");
}

export function missingRequired(groups: ProductOptionGroup[] | undefined, selection: OptionSelection | undefined) {
  return (groups || []).filter((g) => g.required && selectedIds(selection, g.id).length === 0);
}

export type SavedOrder = { ref: string; order_number: string; code: string | null; total?: number; fulfilment?: string; created: number };
const KEY = "tem-orders-v1";
const KEEP_MS = 3 * 24 * 60 * 60 * 1000;

export function loadSavedOrders(): SavedOrder[] {
  try {
    const raw = window.localStorage.getItem(KEY);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list.filter((o) => o && typeof o.ref === "string" && Date.now() - Number(o.created) < KEEP_MS) : [];
  } catch { return []; }
}

export function saveOrder(order: SavedOrder) {
  try {
    const list = [order, ...loadSavedOrders().filter((o) => o.ref !== order.ref)].slice(0, 8);
    window.localStorage.setItem(KEY, JSON.stringify(list));
  } catch { /* Storage unavailable: the code is still shown before payment. */ }
}

export function forgetOrder(ref: string) {
  try { window.localStorage.setItem(KEY, JSON.stringify(loadSavedOrders().filter((o) => o.ref !== ref))); } catch { /* ignore */ }
}

export const formatCode = (code: string) => code.replace(/^(\d{3})(\d{3})$/, "$1 $2");
