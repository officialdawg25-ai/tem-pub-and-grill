import { useEffect, useState } from "react";
import { Minus, Plus, X, ShoppingBag, Share2, Check } from "lucide-react";
import type { Product } from "../data/demo";

export default function ProductDetailDialog({
  product,
  money,
  onClose,
  onAdd,
  whatsappFor,
  shareUrl,
}: {
  product: Product;
  money: (value: number) => string;
  onClose: () => void;
  onAdd: (product: Product, quantity: number) => void;
  /** Prepared WhatsApp enquiry link for the chosen quantity; empty when TEM has no number set. */
  whatsappFor?: (quantity: number) => string;
  shareUrl?: string;
}) {
  const [quantity, setQuantity] = useState(1);
  const [copied, setCopied] = useState(false);
  const priced = !product.is_demo && product.price > 0;
  const whatsapp = whatsappFor ? whatsappFor(quantity) : "";
  async function share() {
    if (!shareUrl) return;
    const data = { title: product.name + " · TEM Pub & Grill", text: product.name + " at TEM Pub & Grill", url: shareUrl };
    try {
      if (navigator.share) { await navigator.share(data); return; }
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true); setTimeout(() => setCopied(false), 2200);
    } catch { /* share sheet dismissed */ }
  }

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  return (
    <div className="product-detail-backdrop" role="presentation" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <section className="product-detail-dialog" role="dialog" aria-modal="true" aria-labelledby="product-detail-title">
        <button className="product-detail-close" type="button" onClick={onClose} aria-label="Close product details"><X size={19}/></button>
        <div className="product-detail-image"><img src={product.image} alt={product.name}/></div>
        <div className="product-detail-copy">
          <span className="section-kicker">{product.category === "braai" ? "TEM GRILL" : "TEM " + product.category.toUpperCase()}</span>
          <h3 id="product-detail-title">{product.name}</h3>
          <p>{product.description}</p>
          <strong className="product-detail-price">{priced ? money(product.price) : "PRICE TBC"}</strong>
          <div className="product-detail-controls">
            <span>QUANTITY</span>
            <div className="quantity-control" aria-label="Choose quantity">
              <button type="button" onClick={() => setQuantity(value => Math.max(1, value - 1))} aria-label="Decrease quantity"><Minus size={13}/></button>
              <b aria-live="polite">{quantity}</b>
              <button type="button" onClick={() => setQuantity(value => Math.min(30, value + 1))} aria-label="Increase quantity"><Plus size={13}/></button>
            </div>
          </div>
          {priced && <div className="product-detail-total"><span>ITEM TOTAL</span><b>{money(product.price * quantity)}</b></div>}
          <button className="button button-dark full-button" type="button" disabled={!priced} onClick={() => onAdd(product, quantity)}>
            <ShoppingBag size={16}/> Add {quantity} to basket {priced && <span>{money(product.price * quantity)}</span>}
          </button>
          <div className="product-detail-secondary">
            {whatsapp && <a className="tem-wa-button" href={whatsapp} target="_blank" rel="noopener noreferrer" data-wa-context="product" data-wa-item={product.name}><WhatsAppGlyph/> Ask on WhatsApp</a>}
            {shareUrl && <button type="button" className="product-detail-share" onClick={() => void share()}>{copied ? <><Check size={15}/> Link copied</> : <><Share2 size={15}/> Share</>}</button>}
          </div>
          {whatsapp && <small className="product-detail-note">WhatsApp opens a chat with TEM. Your order is only placed once TEM confirms it.</small>}
          {product.is_demo && <small className="product-detail-note">Concept item for the TEM demonstration. Product details and price are illustrative until approved by the owner.</small>}
        </div>
      </section>
    </div>
  );
}

export function WhatsAppGlyph({ size = 17 }: { size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" d="M20.52 3.48A11.87 11.87 0 0 0 12.06 0C5.5 0 .16 5.34.16 11.9c0 2.1.55 4.15 1.6 5.95L0 24l6.3-1.65a11.9 11.9 0 0 0 5.75 1.47h.01c6.56 0 11.9-5.34 11.9-11.9 0-3.18-1.24-6.17-3.44-8.44ZM12.06 21.8a9.9 9.9 0 0 1-5.04-1.38l-.36-.21-3.74.98 1-3.65-.24-.37a9.86 9.86 0 0 1-1.51-5.27c0-5.45 4.44-9.89 9.9-9.89 2.64 0 5.12 1.03 6.99 2.9a9.82 9.82 0 0 1 2.9 7c0 5.45-4.44 9.89-9.9 9.89Zm5.43-7.4c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.65.07-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.49-1.77-1.66-2.07-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.62-.92-2.22-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48 0 1.46 1.07 2.88 1.21 3.08.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.69.63.71.23 1.36.2 1.87.12.57-.08 1.76-.72 2.01-1.42.25-.7.25-1.29.17-1.42-.07-.12-.27-.2-.57-.35Z"/></svg>;
}
