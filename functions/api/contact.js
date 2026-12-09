const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status,
  headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
});

export async function onRequestPost({ request, env }) {
  try {
    const form = await request.formData();
    if (form.get("website")) return json({ ok: true });

    const name = String(form.get("name") || "").trim();
    const email = String(form.get("email") || "").trim();
    const message = String(form.get("message") || "").trim();
    const token = String(form.get("cf-turnstile-response") || "");

    if (!name || !email || message.length < 10 || !token) {
      return json({ ok: false, message: "Please complete all required fields." }, 400);
    }
    if (name.length > 100 || email.length > 254 || message.length > 4000) {
      return json({ ok: false, message: "One or more fields are too long." }, 400);
    }

    const verifyBody = new FormData();
    verifyBody.append("secret", env.TURNSTILE_SECRET_KEY);
    verifyBody.append("response", token);
    const ip = request.headers.get("CF-Connecting-IP");
    if (ip) verifyBody.append("remoteip", ip);

    const verification = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      body: verifyBody,
    });
    const result = await verification.json();
    if (!result.success) return json({ ok: false, message: "Verification failed. Please try again." }, 400);

    // Delivery is intentionally provider-neutral. Configure CONTACT_WEBHOOK_URL as a
    // server-side secret pointing to your mail/automation endpoint. The destination
    // stays off the public page and client JavaScript.
    if (!env.CONTACT_WEBHOOK_URL) {
      return json({ ok: false, message: "Contact delivery is not configured yet." }, 503);
    }

    if (!env.MAILER_SHARED_SECRET) {
  return json(
    { ok: false, message: "Contact authentication is not configured." },
    503,
  );
}

const delivery = await fetch(env.CONTACT_WEBHOOK_URL, {
  method: "POST",
  headers: {
    "content-type": "application/json",
    authorization: `Bearer ${env.MAILER_SHARED_SECRET}`,
  },
  body: JSON.stringify({ name, email, message }),
});   

   const delivery = await fetch(env.CONTACT_WEBHOOK_URL, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name, email, message }),
    });
    if (!delivery.ok) return json({ ok: false, message: "Message delivery failed. Please try again later." }, 502);

    return json({ ok: true, message: "Thanks. Your message was sent." });
  } catch {
    return json({ ok: false, message: "Something went wrong. Please try again later." }, 500);
  }
}

export function onRequest(context) {
  if (context.request.method !== "POST") return new Response("Method Not Allowed", { status: 405, headers: { Allow: "POST" } });
  return onRequestPost(context);
}
