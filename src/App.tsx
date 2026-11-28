import { useEffect, useMemo, useState, type FormEvent } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { ArrowRight, ArrowUpRight, Clock3, MapPin, Menu, Minus, Plus, ShoppingBag, Sparkles, X } from "lucide-react";
import { hasSupabaseConfig, supabase } from "./lib/supabase";
import { demoProducts, type Product } from "./data/demo";
import CheckoutForm from "./components/CheckoutForm";

type CartLine = { product: Product; quantity: number };
type Category = "all" | "bakery" | "kitchen" | "braai" | "tavern";
const categories: { id: Category; label: string; number: string }[] = [
  { id: "all", label: "Everything", number: "00" },
  { id: "bakery", label: "TEM Bakery", number: "01" },
  { id: "kitchen", label: "TEM Kitchen", number: "02" },
  { id: "braai", label: "TEM Grill", number: "03" },
];
const money = (value: number) => new Intl.NumberFormat("en-ZA", { style: "currency", currency: "ZAR", maximumFractionDigits: 0 }).format(value);

export default function App() {
  const [products, setProducts] = useState<Product[]>(demoProducts);
  const [category, setCategory] = useState<Category>("all");
  const [activeStore, setActiveStore] = useState<"bakery" | "kitchen" | "tavern" | null>(null);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notice, setNotice] = useState("Preview experience · menu and prices are illustrative");
  const [liveCatalogue, setLiveCatalogue] = useState(false);
  const [menuLoading, setMenuLoading] = useState(true);
  const [settings, setSettings] = useState<any>(null);
  const [paymentNotice, setPaymentNotice] = useState("");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const payment = params.get("payment");
    const paymentRef = params.get("ref");
    if (payment === "cancel") setPaymentNotice("Payment was cancelled. Your order has not been confirmed.");
    if (payment === "return" && paymentRef && supabase) {
      setPaymentNotice("Checking your PayFast payment confirmation…");
      void supabase.functions.invoke("payfast-status", { body: { payment_id: paymentRef } }).then(({ data, error }) => {
        if (error || !data?.status) setPaymentNotice("We have received you back from PayFast. Payment confirmation is still being checked; please do not place the order again yet.");
        else if (data.status === "paid") setPaymentNotice("Payment confirmed. Your TEM order reference is " + data.order_number + ".");
        else if (data.status === "failed" || data.status === "cancelled") setPaymentNotice("PayFast did not confirm this payment. Your order is not marked as paid.");
        else setPaymentNotice("Your payment is awaiting PayFast confirmation. Please allow a moment and refresh this page.");
      });
    }
  }, []);

  useEffect(() => {
    const hero = document.querySelector<HTMLElement>(".hero");
    const header = document.querySelector<HTMLElement>(".site-header");
    if (!hero || !header) return;
    const observer = new IntersectionObserver(([entry]) => header.classList.toggle("is-over-hero", entry.isIntersecting), { threshold: 0.08 });
    observer.observe(hero);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const track = document.querySelector<HTMLElement>(".hero-scroll-track");
    const hero = track?.querySelector<HTMLElement>(".hero");
    if (!track || !hero) return;
    gsap.registerPlugin(ScrollTrigger);
    const context = gsap.context(() => {
      const opening = hero.querySelector<HTMLElement>("[data-hero-opening]");
      const cola = hero.querySelector<HTMLElement>(".hero-product-cola");
      const bread = hero.querySelector<HTMLElement>(".hero-product-bread");
      const chips = hero.querySelector<HTMLElement>(".hero-product-chips");
      const price = hero.querySelector<HTMLElement>("[data-hero-price]");
      const bgCola = hero.querySelector<HTMLElement>(".hero-scene-cola");
      const bgBread = hero.querySelector<HTMLElement>(".hero-scene-bread");
      const lines = gsap.utils.toArray<HTMLElement>("[data-story-line]");
      if (!opening || !cola || !bread || !chips || !price || !bgCola || !bgBread || lines.length < 3) return;

      gsap.set([cola, bread, chips, price, bgCola, bgBread, ...lines], { autoAlpha: 0 });
      gsap.set(cola, { x: 80, y: 0, scale: .82, rotate: 8 });
      gsap.set(bread, { x: 360, y: 0, scale: .78, rotate: 14 });
      gsap.set(chips, { x: -70, y: 30, scale: .8, rotate: -10 });
      gsap.set(lines, { y: 12 });

      const story = gsap.timeline({
        defaults: { ease: "power3.out" },
        scrollTrigger: {
          trigger: track, start: "top top", end: "bottom bottom",
          scrub: .55, invalidateOnRefresh: true
        }
      });
      story.to(opening, { autoAlpha: 0, y: -24, duration: .35 }, .08)
        .to(bgCola, { autoAlpha: 1, duration: .55 }, .28)
        .to(cola, { autoAlpha: 1, x: 0, y: 0, scale: 1, rotate: -7, duration: .65 }, .32)
        .to(lines[0], { autoAlpha: 1, y: 0, duration: .3 }, .34)
        .to(lines[0], { autoAlpha: 0, y: -10, duration: .2 }, .88)
        .to(bgBread, { autoAlpha: 1, duration: .5 }, .92)
        .to(bread, { autoAlpha: 1, x: 0, y: 0, scale: 1, rotate: 2, duration: .72, ease: "back.out(1.2)" }, .94)
        .to(lines[1], { autoAlpha: 1, y: 0, duration: .3 }, .96)
        .to(lines[1], { autoAlpha: 0, y: -10, duration: .2 }, 1.5)
        .to(chips, { autoAlpha: 1, x: 0, y: 0, scale: 1, rotate: 3, duration: .65 }, 1.54)
        .to(lines[2], { autoAlpha: 1, y: 0, duration: .3 }, 1.56)
        .to(lines[2], { autoAlpha: 0, y: -8, duration: .2 }, 2.12)
        .to(price, { autoAlpha: 1, y: 0, duration: .55 }, 2.14);
    }, hero);
    return () => context.revert();
  }, []);

  useEffect(() => {
    const section = document.querySelector<HTMLElement>("#experience");
    if (!section) return;
    gsap.registerPlugin(ScrollTrigger);
    let motion: ReturnType<typeof gsap.matchMedia> | undefined;
    const context = gsap.context(() => {
      motion = gsap.matchMedia();
      motion.add("(prefers-reduced-motion: no-preference)", () => {
        const heading = gsap.timeline({
          scrollTrigger: { trigger: section, start: "top 76%", once: true }
        });
        heading
          .from("[data-experience-kicker]", { y: 14, autoAlpha: 0, duration: 0.55, ease: "power2.out" })
          .from("[data-experience-heading]", { y: 34, autoAlpha: 0, duration: 0.85, ease: "power3.out" }, "-=0.18")
          .from("[data-experience-aside]", { y: 18, autoAlpha: 0, duration: 0.65, ease: "power2.out" }, "-=0.48");

        gsap.from("[data-experience-card]", {
          y: 52, autoAlpha: 0, duration: 0.85, stagger: 0.14, ease: "power3.out",
          scrollTrigger: { trigger: ".experience-gallery", start: "top 78%", once: true }
        });

        gsap.utils.toArray<HTMLElement>("[data-experience-card]").forEach((card) => {
          const photo = card.querySelector<HTMLElement>("[data-experience-image]");
          if (photo) gsap.fromTo(photo, { scale: 1.1, yPercent: -2 }, {
            scale: 1, yPercent: 2, ease: "none",
            scrollTrigger: { trigger: card, start: "top bottom", end: "bottom top", scrub: 0.9 }
          });
        });
      });
    }, section);
    return () => { motion?.revert(); context.revert(); };
  }, []);

  useEffect(() => {
    const handlePopState = () => setActiveStore(window.history.state?.temStore ?? null);
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  function openStore(store: "bakery" | "kitchen" | "tavern") {
    window.history.pushState({ ...(window.history.state || {}), temStore: store }, "", "#store-" + store);
    setActiveStore(store);
  }

  useEffect(() => {
    let active = true;
    async function loadMenu() {
      if (!supabase) { setMenuLoading(false); return; }
      const [menuResult, settingsResult] = await Promise.all([
        supabase.from("products").select("id,name,description,price,image_url,is_demo,categories(slug)").eq("is_published", true).eq("is_available", true).order("sort_order"),
        supabase.from("business_settings").select("business_name,tagline,phone,whatsapp_number,email,address,opening_hours,orders_enabled,collection_enabled,delivery_enabled").eq("id", 1).maybeSingle(),
      ]);
      if (!active) return;
      if (!menuResult.error && menuResult.data?.length) {
        const mapped = menuResult.data.map((row: any) => ({
          id: row.id, name: row.name, description: row.description || "",
          price: Number(row.price), category: ["bakery","kitchen","braai","tavern"].includes(row.categories?.slug) ? row.categories.slug : "kitchen",
          image: row.image_url || "", is_demo: Boolean(row.is_demo),
        })) as Product[];
        setProducts(mapped);
        setLiveCatalogue(true);
        setNotice("Live catalogue · availability and prices supplied by TEM");
      }
      if (!settingsResult.error && settingsResult.data) setSettings(settingsResult.data);
      setMenuLoading(false);
    }
    void loadMenu();
    return () => { active = false; };
  }, []);

  const filtered = useMemo(() => category === "all" ? products : products.filter(p => p.category === category), [category, products]);
  const itemCount = cart.reduce((sum, line) => sum + line.quantity, 0);
  const subtotal = cart.reduce((sum, line) => sum + line.product.price * line.quantity, 0);
  const isPreviewBasket = cart.some(line => line.product.is_demo) || !settings?.orders_enabled || (!settings?.collection_enabled && !settings?.delivery_enabled);

  function add(product: Product) {
    setCart(current => {
      const found = current.find(line => line.product.id === product.id);
      return found ? current.map(line => line.product.id === product.id ? { ...line, quantity: line.quantity + 1 } : line) : [...current, { product, quantity: 1 }];
    });
    setCartOpen(true);
  }
  function changeQuantity(id: string, delta: number) {
    setCart(current => current.map(line => line.product.id === id ? { ...line, quantity: line.quantity + delta } : line).filter(line => line.quantity > 0));
  }

  if (window.location.pathname.startsWith("/manage")) return <ManagementPortal />;

  return (
    <main className="site-shell">
      {paymentNotice && <div className="payment-return-notice" role="status">{paymentNotice}</div>}
      <div className="preview-strip"><span className="preview-dot" /> DEMONSTRATION BUILD <span className="preview-divider">/</span> {notice}</div>
      <header className="site-header">
        <a className="wordmark" href="#" aria-label="TEM home">TEM<span className="wordmark-period">.</span><small>PUB & GRILL</small></a>
        <nav className={mobileOpen ? "main-nav is-open" : "main-nav"}>
          <a href="#experience" onClick={() => setMobileOpen(false)}>The experience</a>
          <a href="#menu" onClick={() => setMobileOpen(false)}>Menu</a>
          <a href="#story" onClick={() => setMobileOpen(false)}>Our story</a>
          <a href="#visit" onClick={() => setMobileOpen(false)}>Find us</a>
        </nav>
        <div className="header-actions">
          <button className="bag-button" onClick={() => setCartOpen(true)} aria-label="Open basket"><ShoppingBag size={17}/><span>Basket</span><b>{itemCount}</b></button>
          <button className="menu-toggle" onClick={() => setMobileOpen(!mobileOpen)} aria-label="Toggle navigation">{mobileOpen ? <X/> : <Menu/>}</button>
        </div>
      </header>

      <div className="hero-scroll-track"><section className="hero" aria-label="TEM Pub and Grill featured combination">
<div className="hero-image"/><div className="hero-scene hero-scene-cola"/><div className="hero-scene hero-scene-bread"/><div className="hero-shade"/>
<div className="hero-opening" data-hero-opening><span className="hero-opening-kicker">A LOCAL PLACE. A GOOD FEELING.</span><h1>TEM <em>Pub &amp; Grill</em></h1><span className="hero-opening-line">GOOD FOOD. GOOD COMPANY.</span><span className="hero-scroll-cue">SCROLL TO DISCOVER <i>↓</i></span></div>
<div className="hero-story-copy"><p data-story-line="one">A familiar favourite.<br/><em>Made for the moment.</em></p><p data-story-line="two">Something cold.<br/><em>Something freshly baked.</em></p><p data-story-line="three">Add a little crunch.<br/><em>Make it a TEM moment.</em></p></div>
<div className="hero-products" aria-label="Coca-Cola, bread and chips"><img className="hero-product hero-product-cola" src="/assets/coca-cola-can.webp" alt="Chilled Coca-Cola can"/><img className="hero-product hero-product-bread" src="/assets/bread-loaf.webp" alt="Fresh loaf of bread"/><div className="hero-product-chips" aria-hidden="true"><i/><i/><i/><i/><i/><i/><i/></div></div>
<div className="hero-price-reveal" data-hero-price><span className="hero-price-kicker">THE TEM COMBINATION</span><div className="hero-price-items"><span><b>Coca-Cola</b><small>R14</small></span><span><b>Chips</b><small>R25</small></span><span><b>Bread</b><small>R10</small></span></div><div className="hero-price-total"><span>ALL TOGETHER</span><strong>R49</strong></div><span className="hero-price-note">A simple combination. A proper good time.</span></div>
<div className="hero-side-note">A LOCAL FAVOURITE IN THE MAKING <span>—</span> TEM PUB &amp; GRILL</div><div className="hero-bottom"><span>01 / TEM</span><span>GOOD FOOD · GOOD COMPANY</span><span>KEEP SCROLLING ↓</span></div>
</section></div>

      <section className="intro-section" id="experience">
        <div className="section-kicker experience-kicker" data-experience-kicker>01 — THE TEM EXPERIENCE</div>
        <div className="experience-heading">
          <h2 data-experience-heading>One place.<br/><em>Many reasons</em><br/>to stay.</h2>
          <div className="experience-aside" data-experience-aside>
            <span>THREE WAYS TO EXPERIENCE TEM</span>
            <div className="experience-aside-rule" />
            <p>Bakery <i>／</i> Kitchen <i>／</i> Tavern</p>
          </div>
        </div>
        <div className="storefront-grid experience-gallery">
          <button data-experience-card className="storefront-card bakery-store" onClick={() => openStore("bakery")}><div className="storefront-photo" data-experience-image/><span className="storefront-number">01 / TEM BAKERY</span><div className="storefront-sign"><span className="storefront-sign-small">FRESH FROM THE OVEN</span><strong>TEM BAKERY</strong><span className="storefront-sign-line"/></div><div className="storefront-enter"><span><b>Step inside</b><small>Explore the counter, shelves & daily favourites</small></span><i><ArrowUpRight/></i></div></button>
          <button data-experience-card className="storefront-card kitchen-store" onClick={() => openStore("kitchen")}><div className="storefront-photo" data-experience-image/><span className="storefront-number">02 / TEM KITCHEN</span><div className="storefront-sign"><span className="storefront-sign-small">MADE TO SATISFY</span><strong>TEM KITCHEN</strong><span className="storefront-sign-line"/></div><div className="storefront-enter"><span><b>Step inside</b><small>Explore the kitchen counter & grill</small></span><i><ArrowUpRight/></i></div></button>
          <button data-experience-card className="storefront-card tavern-store" onClick={() => openStore("tavern")}><div className="storefront-photo" data-experience-image/><span className="storefront-number">03 / TEM TAVERN</span><div className="storefront-sign"><span className="storefront-sign-small">COME TOGETHER</span><strong>TEM TAVERN</strong><span className="storefront-sign-line"/></div><div className="storefront-enter"><span><b>Step inside</b><small>Discover the atmosphere, events & venue</small></span><i><ArrowUpRight/></i></div></button>
        </div>
        {activeStore && <Storefront store={activeStore} products={products.filter(p => activeStore === "kitchen" ? ["kitchen","braai"].includes(p.category) : p.category === activeStore)} liveCatalogue={liveCatalogue} menuLoading={menuLoading} onClose={() => window.history.back()} onAdd={add} money={money} />}
      </section>

      <section className="menu-section" id="menu">
        <div className="menu-heading"><div><div className="section-kicker">02 — SOMETHING FOR THE TABLE</div><h2>Made to be<br/><em>remembered.</em></h2></div><p>Take a look at what a TEM menu could feel like. The owner will supply the final menu, prices and availability before launch.</p></div>
        <div className="menu-controls"><div className="category-tabs">{categories.map(c => <button key={c.id} className={category === c.id ? "category-tab active" : "category-tab"} onClick={() => setCategory(c.id)}><span>{c.number}</span>{c.label}</button>)}</div><span className="menu-count">{menuLoading ? "LOADING MENU" : filtered.length.toString().padStart(2,"0") + " ITEMS"}</span></div>
        {!liveCatalogue && <div className="demo-notice"><Sparkles size={15}/><span>CONCEPT MENU — names, images and prices are illustrative, not confirmed TEM offerings.</span></div>}
        <div className="product-grid">{filtered.map((product,index) => <article className="product-card" key={product.id}><div className="product-photo"><img src={product.image} alt="" loading="lazy"/><span className="product-number">0{index+1}</span><button className="add-product" onClick={() => add(product)} aria-label={"Add " + product.name + " to basket"}><Plus size={18}/></button></div><div className="product-meta"><span>{product.category.toUpperCase()}</span><span>{product.is_demo ? "DEMO ITEM" : "TEM MENU"}</span></div><div className="product-title-row"><h3>{product.name}</h3><strong>{money(product.price)}</strong></div><p>{product.description}</p></article>)}</div>
        <div className="menu-footnote">{liveCatalogue ? "Live menu supplied by TEM · prices shown in South African rand." : "Illustrative pricing in South African rand · final details subject to owner approval."}</div>
      </section>

      <section className="quote-section" id="story"><div className="quote-mark">“</div><p>It's never just about what's on the plate. It's about who you're sharing it with.</p><span>THE TEM WAY OF THINKING</span></section>
      <section className="visit-section" id="visit"><div className="visit-copy"><div className="section-kicker light">03 — YOUR TABLE IS WAITING</div><h2>Make yourself<br/><em>at home.</em></h2><p>Whether you're stopping by for a bite, picking up something freshly made or planning a get-together, we'd love to welcome you.</p><div className="visit-details"><div><MapPin/><span><b>Find TEM</b><small>{settings?.address || "Location details to be confirmed by the owner"}</small></span></div><div><Clock3/><span><b>Opening hours</b><small>Hours to be confirmed</small></span></div></div><a className="button button-ivory" href={settings?.whatsapp_number ? "https://wa.me/" + String(settings.whatsapp_number).replace(/[^0-9]/g,"") : "#"}>Enquire about TEM <ArrowUpRight size={16}/></a><small className="contact-note">Contact details will be connected after owner verification.</small></div><div className="visit-image"><div className="visit-image-overlay"><span>GOOD FOOD</span><span>GOOD COMPANY</span><span>GOOD TIMES</span></div></div></section>
      <footer className="site-footer"><a className="wordmark footer-mark" href="#">TEM<span className="wordmark-period">.</span><small>PUB & GRILL</small></a><p>More than a Tavern.</p><div className="footer-bottom"><span>© {new Date().getFullYear()} TEM PUB & GRILL</span><span>AN EXPERIENCE BY NOCTRA HOURS</span><a href="/manage">OWNER ACCESS <ArrowUpRight size={12}/></a></div></footer>

      {cartOpen && <div className="drawer-backdrop" onMouseDown={e => {if(e.target===e.currentTarget)setCartOpen(false);}}><aside className="cart-drawer"><div className="drawer-head"><div><span className="section-kicker">YOUR SELECTION</span><h2>The basket <em>({itemCount})</em></h2></div><button className="icon-button" onClick={() => setCartOpen(false)} aria-label="Close basket"><X/></button></div>
        {cart.length===0 ? <div className="empty-cart"><ShoppingBag size={30}/><h3>Nothing on the table yet.</h3><p>Explore the menu and add something that catches your eye.</p><button className="button button-dark" onClick={() => setCartOpen(false)}>Explore menu <ArrowRight size={16}/></button></div> : <><div className="cart-lines">{cart.map(line=><div className="cart-line" key={line.product.id}><img src={line.product.image} alt=""/><div className="cart-line-info"><b>{line.product.name}</b><span>{money(line.product.price)}</span><div className="quantity-control"><button onClick={() => changeQuantity(line.product.id,-1)} aria-label="Decrease quantity"><Minus size={13}/></button><span>{line.quantity}</span><button onClick={() => changeQuantity(line.product.id,1)} aria-label="Increase quantity"><Plus size={13}/></button></div></div><strong>{money(line.product.price*line.quantity)}</strong></div>)}</div><div className="cart-total"><span>{isPreviewBasket ? "Illustrative subtotal" : "Subtotal"}</span><b>{money(subtotal)}</b></div>{isPreviewBasket ? <><div className="cart-demo-warning"><Sparkles size={16}/><span>This is a demonstration basket. No order will be sent and no payment will be taken. TEM's menu and ordering details are awaiting owner confirmation.</span></div><button className="button button-dark full-button" onClick={() => setCartOpen(false)}>Continue exploring <ArrowRight size={16}/></button></> : <CheckoutForm cart={cart} collectionEnabled={Boolean(settings?.collection_enabled)} deliveryEnabled={Boolean(settings?.delivery_enabled)} onBack={() => setCartOpen(false)} />}</>}
      </aside></div>}
    </main>
  );
}


function Storefront({store,products,liveCatalogue,menuLoading,onClose,onAdd,money}:{store:"bakery"|"kitchen"|"tavern";products:Product[];liveCatalogue:boolean;menuLoading:boolean;onClose:()=>void;onAdd:(product:Product)=>void;money:(value:number)=>string}) {
  const [aisle,setAisle]=useState("all");
  const info={
    bakery:{name:"TEM Bakery",subtitle:"A little warmth, fresh from the oven.",eyebrow:"THE DAILY BAKE",image:"https://images.unsplash.com/photo-1509440159596-0249088772ff?auto=format&fit=crop&w=1800&q=90",description:"Come in for something freshly made. Browse the bakery counter and discover the goods available today.",departments:["all","bakery"],label:"Bakery counter"},
    kitchen:{name:"TEM Kitchen",subtitle:"Everyday favourites. Made to satisfy.",eyebrow:"THE KITCHEN & GRILL",image:"https://images.unsplash.com/photo-1555939594-58d7cb561ad1?auto=format&fit=crop&w=1800&q=90",description:"From the kitchen counter to the heat of the grill, find something good for the moment.",departments:["all","kitchen","braai"],label:"Kitchen counter"},
    tavern:{name:"TEM Tavern",subtitle:"Pull up a seat. Stay a little longer.",eyebrow:"THE SOCIAL HOUSE",image:"https://images.unsplash.com/photo-1514933651103-005eec06c04b?auto=format&fit=crop&w=1800&q=90",description:"More than a place to stop by. Discover the setting, the moments and the gatherings that make TEM.",departments:["all","tavern"],label:"The tavern"}
  }[store];
  const visible=aisle==="all"?products:products.filter(p=>p.category===aisle);
  return <section className="storefront-interior" role="dialog" aria-modal="true" aria-label={info.name}>
    <div className="storefront-topbar"><button onClick={onClose} className="store-back"><ArrowRight size={15}/> BACK TO TEM</button><span>TEM <i>/</i> {info.name.toUpperCase()}</span><span className="store-open-label"><b/> STORE EXPERIENCE</span></div>
    <div className={"store-interior-hero store-interior-"+store} style={{backgroundImage:"linear-gradient(90deg,rgba(20,17,14,.82),rgba(20,17,14,.18)),url("+info.image+")"}}>
      <div className="store-interior-copy"><span className="store-interior-kicker">{info.eyebrow}</span><h2>{info.name}</h2><p className="store-interior-subtitle">{info.subtitle}</p><p>{info.description}</p><span className="store-door-label">WELCOME IN <span>↓</span></span></div>
      <div className="store-interior-side">TEM PUB & GRILL <i>—</i> A PLACE FOR EVERY APPETITE</div>
    </div>
    {store!=="tavern" ? <div className="store-catalogue">
      <div className="store-section-heading"><div><span className="section-kicker">INSIDE {info.name.toUpperCase()}</span><h3>Explore the <em>counter.</em></h3></div><p>Browse the current selection. Product details and prices remain subject to TEM owner confirmation.</p></div>
      <div className="store-aisles">{info.departments.map(d=><button key={d} className={aisle===d?"active":""} onClick={()=>setAisle(d)}>{d==="all"?"Everything":d==="braai"?"The grill":d==="kitchen"?"Kitchen favourites":"Bakery counter"}</button>)}</div>
      {!liveCatalogue&&<div className="demo-notice"><Sparkles size={15}/> CONCEPT CATALOGUE — illustrative goods, imagery and prices only.</div>}
      {menuLoading?<div className="store-empty">Preparing the shelves…</div>:visible.length?<div className="store-product-grid">{visible.map((p,i)=><article className="store-product" key={p.id}><div className="store-product-image"><img src={p.image} alt="" loading="lazy"/><span>{String(i+1).padStart(2,"0")}</span><button onClick={()=>onAdd(p)} aria-label={"Add "+p.name+" to basket"}><Plus size={17}/></button></div><div className="store-product-meta"><span>{p.category==="braai"?"THE GRILL":p.category.toUpperCase()}</span><span>{p.is_demo?"CONCEPT ITEM":"TEM CATALOGUE"}</span></div><div className="store-product-title"><h4>{p.name}</h4><b>{money(p.price)}</b></div><p>{p.description}</p></article>)}</div>:<div className="store-empty"><span>THE COUNTER IS BEING PREPARED</span><h4>Good things are on their way.</h4><p>Verified TEM products will appear here once the owner supplies the final catalogue.</p></div>}
      <div className="store-endnote">A TEM STORE <span>·</span> {info.label.toUpperCase()} <span>·</span> {visible.length} ITEMS</div>
    </div>:<div className="tavern-interior-content"><div className="tavern-welcome"><span className="section-kicker">THE TEM SOCIAL HOUSE</span><h3>Good times have<br/><em>a place to happen.</em></h3><p>Explore the tavern atmosphere, discover upcoming gatherings and get in touch about hosting or visiting. Event details and availability will be published when confirmed by TEM.</p></div><div className="tavern-feature"><div className="tavern-feature-image"/><div><span className="section-kicker">THE VENUE</span><h4>Your local place to come together.</h4><p>Warm hospitality, good company and a setting for shared moments.</p><a href="#visit" onClick={onClose}>Find TEM & enquire <ArrowUpRight size={15}/></a></div></div><div className="tavern-notice"><Sparkles size={15}/><span>Events, promotions and venue enquiries will appear here as TEM confirms its programme.</span></div></div>}
    <div className="store-interior-footer"><span>TEM. PUB & GRILL</span><span>GOOD FOOD. GOOD COMPANY. GOOD TIMES.</span><button onClick={onClose}>RETURN TO THE EXPERIENCE <ArrowUpRight size={14}/></button></div>
  </section>;
}

function ManagementPortal() {
  const [email,setEmail]=useState("");
  const [password,setPassword]=useState("");
  const [message,setMessage]=useState("Sign in with an authorised TEM staff account.");
  const [loading,setLoading]=useState(false);
  const [user,setUser]=useState<any>(null);
  const [role,setRole]=useState<string|null>(null);
  const [orders,setOrders]=useState<any[]>([]);
  const [products,setProducts]=useState<any[]>([]);
  useEffect(()=>{if(!supabase)return;void supabase.auth.getSession().then(({data})=>{if(data.session)void verifyStaff(data.session.user);});},[]);
  async function verifyStaff(currentUser:any){
    if(!supabase)return;
    const {data,error}=await supabase.from("staff_members").select("role,is_active").eq("user_id",currentUser.id).maybeSingle();
    if(error||!data?.is_active){await supabase.auth.signOut();setMessage("This account is not authorised for TEM management.");return;}
    setUser(currentUser);setRole(data.role);await refreshWorkspace();
  }
  async function refreshWorkspace(){
    if(!supabase)return;
    const [o,p]=await Promise.all([
      supabase.from("orders").select("id,order_number,customer_name,customer_phone,status,payment_status,total,currency,created_at,order_items(name,quantity,line_total)").order("created_at",{ascending:false}).limit(40),
      supabase.from("products").select("id,name,price,is_published,is_available").order("created_at",{ascending:false}).limit(100)
    ]);
    if(!o.error)setOrders(o.data||[]);
    if(!p.error)setProducts(p.data||[]);
  }
  async function signIn(e:FormEvent){
    e.preventDefault();if(!supabase)return;setLoading(true);setMessage("Checking access…");
    const {data,error}=await supabase.auth.signInWithPassword({email,password});
    if(error||!data.user)setMessage(error?.message||"Unable to sign in.");else await verifyStaff(data.user);
    setLoading(false);
  }
  async function updateStatus(id:string,status:string){
    if(!supabase)return;const {error}=await supabase.from("orders").update({status}).eq("id",id);
    if(error)setMessage(error.message);else await refreshWorkspace();
  }
  async function signOut(){await supabase?.auth.signOut();setUser(null);setRole(null);setOrders([]);setProducts([]);}
  return <main className="admin-shell"><header className="admin-header"><a className="wordmark" href="/">TEM<span className="wordmark-period">.</span><small>OWNER STUDIO</small></a><a className="text-link dark-link" href="/">Back to the experience <ArrowUpRight size={15}/></a></header>
    {!hasSupabaseConfig ? <section className="admin-login"><div className="section-kicker">TEM / OWNER ACCESS</div><h1>The business,<br/><em>beautifully managed.</em></h1><p>Management access becomes available once the TEM Supabase connection is configured.</p><span className="admin-message">Backend configuration is not yet connected.</span></section> :
    !user ? <section className="admin-login"><div className="section-kicker">TEM / OWNER ACCESS</div><h1>The business,<br/><em>beautifully managed.</em></h1><p>A private workspace for the people who make TEM happen.</p><form onSubmit={signIn} className="admin-form"><label>Email address<input type="email" value={email} onChange={e=>setEmail(e.target.value)} required autoComplete="username"/></label><label>Password<input type="password" value={password} onChange={e=>setPassword(e.target.value)} required autoComplete="current-password"/></label><button className="button button-dark full-button" disabled={loading}>{loading?"Signing in…":"Sign in securely"} <ArrowRight size={16}/></button><small className="admin-message">{message}</small></form></section> :
    <section className="admin-workspace"><div className="admin-title-row"><div><div className="section-kicker">TEM / OPERATIONS</div><h1>Good morning.</h1><p>Welcome to your business workspace.</p></div><button className="button button-outline" onClick={signOut}>Sign out</button></div><div className="admin-summary"><div><span>OPEN ORDERS</span><b>{orders.filter(o=>!["completed","cancelled"].includes(o.status)).length}</b></div><div><span>MENU ITEMS</span><b>{products.length}</b></div><div><span>ACCESS LEVEL</span><b className="role-label">{role}</b></div></div><div className="admin-content-grid"><section className="admin-panel"><div className="panel-heading"><h2>Recent orders</h2><span>{orders.length} records</span></div>{orders.length?orders.map(o=><article className="admin-order" key={o.id}><div><b>{o.order_number}</b><span>{o.customer_name} · {o.customer_phone}</span><small>{new Date(o.created_at).toLocaleString("en-ZA")}</small><small>{(o.order_items||[]).map((i:any)=>i.quantity+" × "+i.name).join(" · ")}</small><small className="admin-payment-status">PAYMENT: {String(o.payment_status||"not_required").replace("_"," ").toUpperCase()}</small></div><div className="order-actions"><strong>{money(Number(o.total))}</strong><select value={o.status} onChange={e=>void updateStatus(o.id,e.target.value)}><option value="submitted">Submitted</option><option value="received">Received</option><option value="confirmed">Confirmed</option><option value="preparing">Preparing</option><option value="ready">Ready</option><option value="completed">Completed</option><option value="cancelled">Cancelled</option></select></div></article>):<div className="admin-empty">No orders yet. New customer orders will appear here once ordering is enabled.</div>}</section><section className="admin-panel"><div className="panel-heading"><h2>Menu catalogue</h2><span>{products.length} items</span></div>{products.length?products.map(p=><div className="admin-product" key={p.id}><div><b>{p.name}</b><small>{money(Number(p.price))} · {p.is_published?"Published":"Draft"} · {p.is_available?"Available":"Unavailable"}</small></div></div>):<div className="admin-empty">Your catalogue is waiting for verified products, descriptions and prices.</div>}<p className="admin-hint">Product editing and publishing tools are planned for the next management milestone.</p></section></div></section>}
  </main>;
}
