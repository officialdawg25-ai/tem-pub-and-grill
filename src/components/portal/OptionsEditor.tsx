import { Plus, Trash2 } from "lucide-react";
import type { ProductOptionGroup } from "../../lib/orders";

const slug = (s: string) => s.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "option";
const PRESETS: Array<[string, ProductOptionGroup]> = [
  ["Sauce / no sauce", { id: "sauce", label: "Sauce", required: true, multi: false, choices: [{ id: "with", label: "With sauce", price: 0 }, { id: "none", label: "No sauce", price: 0 }] }],
  ["Spice level", { id: "spice", label: "Spice level", required: true, multi: false, choices: [{ id: "mild", label: "Mild", price: 0 }, { id: "medium", label: "Medium", price: 0 }, { id: "hot", label: "Hot", price: 0 }] }],
  ["Extras (optional)", { id: "extras", label: "Extras", required: false, multi: true, choices: [{ id: "extra-sauce", label: "Extra sauce", price: 0 }] }],
];

// Owner/manager editor for "how would you like it?" choices on a product.
export function OptionsEditor({ value, onChange }: { value: ProductOptionGroup[]; onChange: (next: ProductOptionGroup[]) => void }) {
  const groups = value || [];
  const set = (i: number, patch: Partial<ProductOptionGroup>) => onChange(groups.map((g, k) => k === i ? { ...g, ...patch } : g));
  const uniqueId = (base: string, taken: string[]) => { let id = slug(base); let n = 2; while (taken.includes(id)) id = slug(base) + "-" + n++; return id; };
  return <div className="tp-options-editor">
    <div className="tp-options-head"><b>Customer preferences</b><small>Shown when a customer adds this item, e.g. fries with or without sauce. Prices are added on top of the item price.</small></div>
    {groups.map((g, i) => <div className="tp-option-group" key={i}>
      <div className="tp-option-row">
        <input value={g.label} placeholder="Question, e.g. Sauce" onChange={(e) => set(i, { label: e.target.value })} aria-label="Preference name"/>
        <label className="tp-mini-check"><input type="checkbox" checked={Boolean(g.required)} onChange={(e) => set(i, { required: e.target.checked })}/> Required</label>
        <label className="tp-mini-check"><input type="checkbox" checked={Boolean(g.multi)} onChange={(e) => set(i, { multi: e.target.checked })}/> Allow several</label>
        <button type="button" className="tp-icon-btn" onClick={() => onChange(groups.filter((_, k) => k !== i))} aria-label="Remove preference"><Trash2 size={15}/></button>
      </div>
      {g.choices.map((c, j) => <div className="tp-option-row tp-choice" key={j}>
        <input value={c.label} placeholder="Choice, e.g. No sauce" onChange={(e) => set(i, { choices: g.choices.map((x, k) => k === j ? { ...x, label: e.target.value } : x) })} aria-label="Choice"/>
        <label className="tp-price">+ R<input type="number" min="0" step="0.5" value={c.price ?? 0} onChange={(e) => set(i, { choices: g.choices.map((x, k) => k === j ? { ...x, price: Math.max(0, Number(e.target.value) || 0) } : x) })} aria-label="Extra price"/></label>
        <button type="button" className="tp-icon-btn" disabled={g.choices.length <= 1} onClick={() => set(i, { choices: g.choices.filter((_, k) => k !== j) })} aria-label="Remove choice"><Trash2 size={14}/></button>
      </div>)}
      <button type="button" className="tp-link" onClick={() => set(i, { choices: [...g.choices, { id: uniqueId("choice", g.choices.map((x) => x.id)), label: "", price: 0 }] })}><Plus size={13}/> Add choice</button>
    </div>)}
    <div className="tp-option-presets">
      <button type="button" className="tp-btn tp-btn-ghost" onClick={() => onChange([...groups, { id: uniqueId("preference", groups.map((g) => g.id)), label: "", required: true, multi: false, choices: [{ id: "choice-1", label: "", price: 0 }] }])}><Plus size={14}/> Add preference</button>
      {PRESETS.map(([label, preset]) => <button type="button" key={label} className="tp-chip" onClick={() => onChange([...groups, { ...preset, id: uniqueId(preset.id, groups.map((g) => g.id)) }])}>{label}</button>)}
    </div>
  </div>;
}

// Drop empty rows and make ids stable/unique before saving.
export function cleanOptions(groups: ProductOptionGroup[]): ProductOptionGroup[] {
  const used = new Set<string>();
  return (groups || []).map((g) => {
    let id = g.id || slug(g.label); while (used.has(id)) id += "-x"; used.add(id);
    const ids = new Set<string>();
    const choices = g.choices.filter((c) => c.label.trim()).map((c) => { let cid = c.id || slug(c.label); while (ids.has(cid)) cid += "-x"; ids.add(cid); return { id: cid, label: c.label.trim().slice(0, 60), price: Math.max(0, Number(c.price) || 0) }; });
    return { id, label: g.label.trim().slice(0, 60), required: Boolean(g.required), multi: Boolean(g.multi), choices };
  }).filter((g) => g.label && g.choices.length);
}
