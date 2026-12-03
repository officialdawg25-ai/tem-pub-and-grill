import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": Deno.env.get("TEM_ALLOWED_ORIGIN") ?? "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};

function reply(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), { status, headers: corsHeaders });
}

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return reply(405, { error: "Method not allowed" });

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceRoleKey) return reply(500, { error: "Order service is not configured" });

  let body: Record<string, unknown>;
  try { body = await request.json(); } catch { return reply(400, { error: "Invalid request body" }); }
  if (typeof body.name !== "string" || body.name.trim().length < 2 || body.name.length > 120) return reply(400, { error: "Enter your name" });
  if (typeof body.phone !== "string" || body.phone.replace(/[^0-9+]/g, "").length < 7 || body.phone.length > 30) return reply(400, { error: "Enter a valid phone number" });
  if (!Array.isArray(body.items) || body.items.length < 1 || body.items.length > 20) return reply(400, { error: "Your basket is empty or invalid" });
  const items = body.items as Array<Record<string, unknown>>;
  if (items.some(item => typeof item.product_id !== "string" || !/^[0-9a-f-]{36}$/i.test(item.product_id) || !Number.isInteger(item.quantity) || Number(item.quantity) < 1 || Number(item.quantity) > 30)) {
    return reply(400, { error: "One or more basket items are invalid" });
  }
  if (body.fulfilment_method !== "collection" && body.fulfilment_method !== "delivery") return reply(400, { error: "Choose a fulfilment method" });

  const client = createClient(supabaseUrl, serviceRoleKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await client.rpc("create_tem_order", {
    p_customer_name: body.name.trim(),
    p_customer_phone: body.phone.trim(),
    p_customer_email: typeof body.email === "string" ? body.email.trim().slice(0, 254) : null,
    p_items: items,
    p_fulfilment_method: body.fulfilment_method,
    p_delivery_address: typeof body.address === "string" ? body.address.trim().slice(0, 500) : null,
    p_customer_note: typeof body.note === "string" ? body.note.trim().slice(0, 1000) : null,
  });
  if (error) {
    const safeMessage = error.message.includes("not enabled") || error.message.includes("not currently") || error.message.includes("no longer available")
      ? error.message : "We could not submit your order. Please check your details and try again.";
    return reply(400, { error: safeMessage });
  }
  return reply(200, { order: data });
});
