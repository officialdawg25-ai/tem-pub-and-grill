// PayFast helpers shared by checkout (signing) and ITN (verification).

// PayFast signs with PHP's urlencode(): spaces become "+", and every character
// except A-Z a-z 0-9 - _ . is percent-encoded with upper-case hex. JavaScript's
// encodeURIComponent leaves ! ' ( ) * ~ alone, which breaks signatures for names
// such as "O'Neil", so those are encoded here as well.
export function phpUrlEncode(value: string): string {
  return encodeURIComponent(value)
    .replace(/[!'()*~]/g, (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase())
    .replace(/%20/g, "+");
}

// MD5 (PayFast signatures). Web Crypto in Deno does not offer MD5.
export function md5(input:string){
 const bytes=[...new TextEncoder().encode(input)],bitLength=BigInt(bytes.length)*8n;
 bytes.push(0x80);while(bytes.length%64!==56)bytes.push(0);
 for(let i=0n;i<8n;i++)bytes.push(Number((bitLength>>(8n*i))&255n));
 const shifts=[7,12,17,22,7,12,17,22,7,12,17,22,7,12,17,22,5,9,14,20,5,9,14,20,5,9,14,20,5,9,14,20,4,11,16,23,4,11,16,23,4,11,16,23,4,11,16,23,6,10,15,21,6,10,15,21,6,10,15,21,6,10,15,21];
 const k=Array.from({length:64},(_,i)=>Math.floor(Math.abs(Math.sin(i+1))*4294967296)>>>0);
 let a0=0x67452301,b0=0xefcdab89,c0=0x98badcfe,d0=0x10325476;
 const rot=(x:number,n:number)=>(x<<n)|(x>>>(32-n));
 for(let offset=0;offset<bytes.length;offset+=64){
  const m=Array.from({length:16},(_,i)=>(bytes[offset+i*4]|(bytes[offset+i*4+1]<<8)|(bytes[offset+i*4+2]<<16)|(bytes[offset+i*4+3]<<24))>>>0);
  let a=a0,b=b0,c=c0,d=d0;
  for(let i=0;i<64;i++){
   let f:number,g:number;
   if(i<16){f=(b&c)|(~b&d);g=i;}
   else if(i<32){f=(d&b)|(~d&c);g=(5*i+1)%16;}
   else if(i<48){f=b^c^d;g=(3*i+5)%16;}
   else{f=c^(b|~d);g=(7*i)%16;}
   const next=d;d=c;c=b;b=(b+rot((a+f+k[i]+m[g])>>>0,shifts[i]))>>>0;a=next;
  }
  a0=(a0+a)>>>0;b0=(b0+b)>>>0;c0=(c0+c)>>>0;d0=(d0+d)>>>0;
 }
 return [a0,b0,c0,d0].map(n=>[0,8,16,24].map(s=>((n>>>s)&255).toString(16).padStart(2,"0")).join("")).join("");
}

/** Signature for the hosted-checkout form: non-empty fields, in the order given. */
export function checkoutSignature(fields: Record<string, string>, passphrase: string): string {
  const parts = Object.entries(fields).filter(([, v]) => v !== "").map(([k, v]) => k + "=" + phpUrlEncode(v.trim()));
  if (passphrase) parts.push("passphrase=" + phpUrlEncode(passphrase.trim()));
  return md5(parts.join("&"));
}

/** Signature check for an ITN: every field PayFast posted before "signature",
 *  in the order received, empty values included (PayFast's own reference code). */
export function itnSignatureValid(rawBody: string, passphrase: string): boolean {
  const parts: string[] = [];
  let signature = "";
  for (const [key, value] of new URLSearchParams(rawBody).entries()) {
    if (key === "signature") { signature = value; break; }
    parts.push(key + "=" + phpUrlEncode(value));
  }
  if (!signature) return false;
  if (passphrase) parts.push("passphrase=" + phpUrlEncode(passphrase.trim()));
  return md5(parts.join("&")) === signature.toLowerCase();
}

const PAYFAST_HOSTS = ["www.payfast.co.za", "w1w.payfast.co.za", "w2w.payfast.co.za", "sandbox.payfast.co.za"];
const PAYFAST_RANGES: Array<[string, number]> = [["197.97.145.144", 28], ["41.74.179.192", 27], ["102.216.36.0", 28], ["102.216.36.128", 28], ["144.126.193.139", 32]];
function ipv4(ip: string) { const p = ip.split("."); if (p.length !== 4 || p.some((x) => !/^\d+$/.test(x) || Number(x) > 255)) return null; return p.reduce((n, x) => (n * 256 + Number(x)) >>> 0, 0) >>> 0; }
function inRange(ip: string) { const n = ipv4(ip); if (n === null) return false; return PAYFAST_RANGES.some(([base, bits]) => { const mask = bits === 0 ? 0 : (0xffffffff << (32 - bits)) >>> 0; return (n & mask) === (ipv4(base)! & mask); }); }

/** PayFast's documented source check: the published ranges, or the current DNS
 *  records of PayFast's notification hosts. */
export async function isPayFastSource(ip: string): Promise<boolean> {
  if (!ip) return false;
  if (inRange(ip)) return true;
  for (const host of PAYFAST_HOSTS) {
    try { if ((await Deno.resolveDns(host, "A")).includes(ip)) return true; } catch { /* DNS unavailable: fall back to ranges */ }
  }
  return false;
}
