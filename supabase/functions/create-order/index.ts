// Retired. Orders are created only through payfast-checkout, which attaches a
// PayFast payment to every order. This endpoint used to create orders marked
// "payment not required", so it now refuses every request.
Deno.serve(() =>
  new Response(JSON.stringify({ error: "This ordering endpoint has been retired." }), {
    status: 410,
    headers: { "Content-Type": "application/json" },
  })
);
