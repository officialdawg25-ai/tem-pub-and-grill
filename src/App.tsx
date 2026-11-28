import { useEffect, useMemo, useState, type FormEvent } from "react";
import { ArrowDown, ArrowRight, ArrowUpRight, Clock3, MapPin, Menu, Minus, Plus, ShoppingBag, Sparkles, X } from "lucide-react";
import { hasSupabaseConfig, supabase } from "./lib/supabase";
import { demoProducts, type Product } from "./data/demo";
import CheckoutForm from "./components/CheckoutForm";

type CartLine = { product: Product; quantity: number };
type Category = "all" | "bakery" | "kitchen" | "braai";
const categories: { id: Category; label: string; number: string }[] = [
  { id: "all", label: "Everything", number: "00" },
  { id: "bakery", label: "The bakery", number: "01" },
  { id: "kitchen", label: "The kitchen", number: "02" },
  { id: "braai", label: "The braai", number: "03" },
];
const money = (value: number) => new Intl.NumberFormat("en-ZA", { style: "currency", currency: "ZAR", maximumFractionDigits: 0 }).format(value);

export default function App() {
  const [products, setProducts] = useState<Product[]>(demoProducts);
  const [category, setCategory] = useState<Category>("all");
  const [cart, setCart] = useState<CartLine[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notice, setNotice] = useState("Preview experience · menu and prices are illustrative");
  const [liveCatalogue, setLiveCatalogue] = useState(false);
  const [orderResult, setOrderResult] = useState<any>(null);
  const [menuLoading, setMenuLoading] = useState(true);
  const [settings, setSettings] = useState<any>(null);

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
          price: Number(row.price), category: ["bakery","kitchen","braai"].includes(row.categories?.slug) ? row.categories.slug : "kitchen",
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
    <main>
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

      <section className="hero">
        <div className="hero-image" /><div className="hero-shade" />
        <div className="hero-content">
          <div className="eyebrow light"><span /> A PLACE FOR EVERY APPETITE</div>
          <h1>Good food.<br/><em>Good company.</em><br/>Good times.</h1>
          <p>From the first bite at the bakery to the last story around the fire. There's more to TEM than meets the eye.</p>
          <div className="hero-actions"><a className="button button-copper" href="#menu">Explore the menu <ArrowUpRight size={16}/></a><a className="text-link light-link" href="#experience">Discover TEM <ArrowDown size={15}/></a></div>
        </div>
        <div className="hero-side-note">A LOCAL FAVOURITE IN THE MAKING <span>—</span> DETAILS TO BE CONFIRMED</div>
        <div className="hero-bottom"><span>01 / 04</span><span>BAKERY · KITCHEN · BRAAI · TAVERN</span><span>SCROLL TO EXPLORE ↓</span></div>
      </section>

      <section className="intro-section" id="experience">
        <div className="section-kicker">01 — THE TEM EXPERIENCE</div>
        <div className="intro-grid"><h2>One place.<br/><em>Many reasons</em><br/>to stay.</h2><div className="intro-copy"><p className="lead">A neighbourhood gathering place built around the things that bring people together.</p><p>Freshly baked favourites. Something good from the kitchen. The unmistakable flavour of the braai. And a welcoming place to spend time.</p><a className="text-link dark-link" href="#story">A little more about us <ArrowUpRight size={16}/></a></div></div>
        <div className="experience-grid">
          <a className="experience-tile bakery-tile" href="#menu" onClick={() => setCategory("bakery")}><div className="tile-image"/><span className="tile-index">01 / FRESHLY MADE</span><div className="tile-bottom"><div><h3>The bakery</h3><p>Something lovely to take away.</p></div><span className="round-arrow"><ArrowUpRight/></span></div></a>
          <a className="experience-tile kitchen-tile" href="#menu" onClick={() => setCategory("kitchen")}><div className="tile-image"/><span className="tile-index">02 / MADE TO SATISFY</span><div className="tile-bottom"><div><h3>The kitchen</h3><p>Everyday favourites, done right.</p></div><span className="round-arrow"><ArrowUpRight/></span></div></a>
          <a className="experience-tile braai-tile" href="#menu" onClick={() => setCategory("braai")}><div className="tile-image"/><span className="tile-index">03 / OVER THE FIRE</span><div className="tile-bottom"><div><h3>The braai</h3><p>Fire, flavour and good company.</p></div><span className="round-arrow"><ArrowUpRight/></span></div></a>
          <a className="experience-tile tavern-tile" href="#visit"><div className="tile-image"/><span className="tile-index">04 / COME TOGETHER</span><div className="tile-bottom"><div><h3>The tavern</h3><p>A place to make a moment of it.</p></div><span className="round-arrow"><ArrowUpRight/></span></div></a>
        </div>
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
        {cart.length===0 ? <div className="empty-cart"><ShoppingBag size={30}/><h3>Nothing on the table yet.</h3><p>Explore the menu and add something that catches your eye.</p><button className="button button-dark" onClick={() => setCartOpen(false)}>Explore menu <ArrowRight size={16}/></button></div> : <><div className="cart-lines">{cart.map(line=><div className="cart-line" key={line.product.id}><img src={line.product.image} alt=""/><div className="cart-line-info"><b>{line.product.name}</b><span>{money(line.product.price)}</span><div className="quantity-control"><button onClick={() => changeQuantity(line.product.id,-1)} aria-label="Decrease quantity"><Minus size={13}/></button><span>{line.quantity}</span><button onClick={() => changeQuantity(line.product.id,1)} aria-label="Increase quantity"><Plus size={13}/></button></div></div><strong>{money(line.product.price*line.quantity)}</strong></div>)}</div><div className="cart-total"><span>{isPreviewBasket ? "Illustrative subtotal" : "Subtotal"}</span><b>{money(subtotal)}</b></div>{isPreviewBasket ? <><div className="cart-demo-warning"><Sparkles size={16}/><span>This is a demonstration basket. No order will be sent and no payment will be taken. TEM's menu and ordering details are awaiting owner confirmation.</span></div><button className="button button-dark full-button" onClick={() => setCartOpen(false)}>Continue exploring <ArrowRight size={16}/></button></> : orderResult ? <div className="order-success"><span className="success-icon">✓</span><h3>Order submitted.</h3><p>Your reference is <b>{orderResult.order_number}</b>. TEM will confirm the order with you directly.</p><button className="button button-dark full-button" onClick={() => {setOrderResult(null);setCartOpen(false);}}>Done <ArrowRight size={16}/></button></div> : <CheckoutForm cart={cart} collectionEnabled={Boolean(settings?.collection_enabled)} deliveryEnabled={Boolean(settings?.delivery_enabled)} onBack={() => setCartOpen(false)} onSuccess={result => {setOrderResult(result);setCart([]);}} />}</>}
      </aside></div>}
    </main>
  );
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
      supabase.from("orders").select("id,order_number,customer_name,customer_phone,status,total,currency,created_at,order_items(name,quantity,line_total)").order("created_at",{ascending:false}).limit(40),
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
    <section className="admin-workspace"><div className="admin-title-row"><div><div className="section-kicker">TEM / OPERATIONS</div><h1>Good morning.</h1><p>Welcome to your business workspace.</p></div><button className="button button-outline" onClick={signOut}>Sign out</button></div><div className="admin-summary"><div><span>OPEN ORDERS</span><b>{orders.filter(o=>!["completed","cancelled"].includes(o.status)).length}</b></div><div><span>MENU ITEMS</span><b>{products.length}</b></div><div><span>ACCESS LEVEL</span><b className="role-label">{role}</b></div></div><div className="admin-content-grid"><section className="admin-panel"><div className="panel-heading"><h2>Recent orders</h2><span>{orders.length} records</span></div>{orders.length?orders.map(o=><article className="admin-order" key={o.id}><div><b>{o.order_number}</b><span>{o.customer_name} · {o.customer_phone}</span><small>{new Date(o.created_at).toLocaleString("en-ZA")}</small><small>{(o.order_items||[]).map((i:any)=>i.quantity+" × "+i.name).join(" · ")}</small></div><div className="order-actions"><strong>{money(Number(o.total))}</strong><select value={o.status} onChange={e=>void updateStatus(o.id,e.target.value)}><option value="submitted">Submitted</option><option value="received">Received</option><option value="confirmed">Confirmed</option><option value="preparing">Preparing</option><option value="ready">Ready</option><option value="completed">Completed</option><option value="cancelled">Cancelled</option></select></div></article>):<div className="admin-empty">No orders yet. New customer orders will appear here once ordering is enabled.</div>}</section><section className="admin-panel"><div className="panel-heading"><h2>Menu catalogue</h2><span>{products.length} items</span></div>{products.length?products.map(p=><div className="admin-product" key={p.id}><div><b>{p.name}</b><small>{money(Number(p.price))} · {p.is_published?"Published":"Draft"} · {p.is_available?"Available":"Unavailable"}</small></div></div>):<div className="admin-empty">Your catalogue is waiting for verified products, descriptions and prices.</div>}<p className="admin-hint">Product editing and publishing tools are planned for the next management milestone.</p></section></div></section>}
  </main>;
}
