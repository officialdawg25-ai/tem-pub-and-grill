import { useEffect, useState } from "react";
import { Minus, Plus, X, ShoppingBag } from "lucide-react";
import type { Product } from "../data/demo";

export default function ProductDetailDialog({
  product,
  money,
  onClose,
  onAdd,
}: {
  product: Product;
  money: (value: number) => string;
  onClose: () => void;
  onAdd: (product: Product, quantity: number) => void;
}) {
  const [quantity, setQuantity] = useState(1);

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
          <strong className="product-detail-price">{money(product.price)}</strong>
          <div className="product-detail-controls">
            <span>QUANTITY</span>
            <div className="quantity-control" aria-label="Choose quantity">
              <button type="button" onClick={() => setQuantity(value => Math.max(1, value - 1))} aria-label="Decrease quantity"><Minus size={13}/></button>
              <b aria-live="polite">{quantity}</b>
              <button type="button" onClick={() => setQuantity(value => Math.min(30, value + 1))} aria-label="Increase quantity"><Plus size={13}/></button>
            </div>
          </div>
          <div className="product-detail-total"><span>ITEM TOTAL</span><b>{money(product.price * quantity)}</b></div>
          <button className="button button-dark full-button" type="button" onClick={() => onAdd(product, quantity)}>
            <ShoppingBag size={16}/> Add {quantity} to basket <span>{money(product.price * quantity)}</span>
          </button>
          {product.is_demo && <small className="product-detail-note">Concept item for the TEM demonstration. Product details and price are illustrative until approved by the owner.</small>}
        </div>
      </section>
    </div>
  );
}
