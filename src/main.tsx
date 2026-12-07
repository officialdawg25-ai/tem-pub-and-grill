import React, { Component, type ErrorInfo, type ReactNode } from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import "./styles.css";
import { initAnalytics } from "./lib/analytics";
import { captureAttribution } from "./lib/social";

class AppErrorBoundary extends Component<{children:ReactNode},{error:Error|null}> {
  state={error:null as Error|null};
  static getDerivedStateFromError(error:Error) { return {error}; }
  componentDidCatch(error:Error, info:ErrorInfo) {
    console.error("TEM application render failure:", error, info.componentStack);
  }
  render() {
    if (this.state.error) {
      return <main style={{minHeight:"100svh",display:"grid",placeItems:"center",padding:"32px",background:"#f4efe7",color:"#24211e",fontFamily:"Arial,Helvetica,sans-serif"}}>
        <section style={{maxWidth:560,width:"100%"}}>
          <p style={{fontSize:11,letterSpacing:".18em",color:"#8b7969"}}>TEM PUB &amp; GRILL · PREVIEW</p>
          <h1 style={{fontSize:"clamp(34px,7vw,58px)",lineHeight:1.05,margin:"18px 0"}}>We’re getting things<br/>back on track.</h1>
          <p style={{fontSize:15,lineHeight:1.7}}>The page encountered an unexpected error while loading. Your visit has not affected any orders or account data.</p>
          <pre style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere",padding:16,background:"#e9e1d6",fontSize:12,lineHeight:1.5}}>{this.state.error.message}</pre>
          <button onClick={()=>window.location.reload()} style={{marginTop:12,padding:"14px 20px",border:0,background:"#24211e",color:"#fff",cursor:"pointer"}}>Reload TEM</button>
        </section>
      </main>;
    }
    return this.props.children;
  }
}

// Belt and braces: platform hostnames (*.pages.dev, *.workers.dev) must never
// be indexed, whatever headers the platform sends.
if (/\.(pages|workers)\.dev$/i.test(window.location.hostname)) {
  let robots = document.querySelector<HTMLMetaElement>('meta[name="robots"]');
  if (!robots) { robots = document.createElement("meta"); robots.name = "robots"; document.head.appendChild(robots); }
  robots.content = "noindex, nofollow";
}

captureAttribution();
initAnalytics();

// A tab opened before a new deploy can fail to load a code-split file. Vite reports
// that here; reload once so the visitor gets the current build instead of an error.
window.addEventListener("vite:preloadError", (event) => {
  try {
    const last = Number(sessionStorage.getItem("tem-chunk-reload") || 0);
    if (Date.now() - last < 30000) return;
    sessionStorage.setItem("tem-chunk-reload", String(Date.now()));
  } catch { /* storage blocked: still reload */ }
  event.preventDefault();
  window.location.reload();
});

// Media cache (public/sw.js): images, scroll frames and videos are kept on the
// visitor's device so repeat visits do not download them again.
if ("serviceWorker" in navigator && import.meta.env.PROD) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch((error) => console.warn("TEM media cache unavailable:", error));
  }, { once: true });
}

const root=document.getElementById("root");
if (!root) throw new Error("TEM root element #root was not found.");
ReactDOM.createRoot(root).render(<React.StrictMode><AppErrorBoundary><App/></AppErrorBoundary></React.StrictMode>);
