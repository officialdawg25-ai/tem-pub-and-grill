import { useEffect, useState } from "react";
import { Check, Minus, Plus, X } from "lucide-react";
import type { Product } from "../data/demo";
import { missingRequired, optionExtra, selectedIds, type OptionSelection } from "../lib/orders";

// "How would you like it?" step for items with preferences (e.g. fries with or
// without sauce). Required choices must be made before the item can be added.
export default function ProductOptionsDialog({ product, money, onClose, onAdd }: {
  product: Product;
  money: (value: number) => string;
  onClose: () => void;
  onAdd: (product: Product, quantity: number, options: OptionSelection, note: string) => void;
}) {
  const groups = product.options || [];
  const [selection, setSelection] = useState<OptionSelection>(() => Object.fromEntries(groups.filter((g) => g.required && !g.multi && g.choices.length === 1).map((g) => [g.id, g.choices[0].id])));
  const [quantity, setQuantity] = useState(1);
  const [note, setNote] = useState("");
  const [tried, setTried] = useState(false);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  const missing = missingRequired(groups, selection);
  const unit = product.price + optionExtra(groups, selection);
  function toggle(groupId: string, choiceId: string, multi?: boolean) {
    setSelection((current) => {
      if (!multi) return { ...current, [groupId]: choiceId };
      const ids = selectedIds(current, groupId);
      return { ...current, [groupId]: ids.includes(choiceId) ? ids.filter((id) => id !== choiceId) : [...ids, choiceId] };
    });
  }
  return <div className="product-detail-backdrop tem-options-backdrop" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
    <section className="tem-options-dialog" role="dialog" aria-modal="true" aria-labelledby="tem-options-title">
      <header>
        {product.image && <img src={product.image} alt=""/>}
        <div><span>MAKE IT YOURS</span><h3 id="tem-options-title">{product.name}</h3><b>{product.is_demo || product.price <= 0 ? "Price to be confirmed" : money(unit)}</b></div>
        <button type="button" className="tem-options-close" onClick={onClose} aria-label="Close"><X size={18}/></button>
      </header>
      <div className="tem-options-body">
        {groups.map((g) => {
          const ids = selectedIds(selection, g.id);
          const invalid = tried && g.required && !ids.length;
          return <fieldset key={g.id} className={invalid ? "is-invalid" : ""}>
            <legend>{g.label}<small>{g.required ? "REQUIRED" : "OPTIONAL"}{g.multi ? " · CHOOSE ANY" : " · CHOOSE ONE"}</small></legend>
            <div className="tem-options-choices">
              {g.choices.map((c) => {
                const on = ids.includes(c.id);
                return <button type="button" key={c.id} className={on ? "is-on" : ""} aria-pressed={on} onClick={() => toggle(g.id, c.id, g.multi)}>
                  <i>{on && <Check size={14}/>}</i><span>{c.label}</span>{c.price ? <em>+{money(c.price)}</em> : null}
                </button>;
              })}
            </div>
            {invalid && <p role="alert">Please choose {g.label.toLowerCase()}.</p>}
          </fieldset>;
        })}
        <label className="tem-options-note">Anything else for the kitchen? <small>OPTIONAL</small>
          <input value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} placeholder="e.g. extra crispy"/>
        </label>
      </div>
      <footer>
        <div className="quantity-control" aria-label="Choose quantity">
          <button type="button" onClick={() => setQuantity((q) => Math.max(1, q - 1))} aria-label="Decrease quantity"><Minus size={14}/></button>
          <b aria-live="polite">{quantity}</b>
          <button type="button" onClick={() => setQuantity((q) => Math.min(30, q + 1))} aria-label="Increase quantity"><Plus size={14}/></button>
        </div>
        <button type="button" className="tem-options-add" onClick={() => { setTried(true); if (!missing.length) onAdd(product, quantity, selection, note.trim()); }}>
          Add to basket{product.is_demo || product.price <= 0 ? "" : " · " + money(unit * quantity)}
        </button>
      </footer>
    </section>
  </div>;
}
