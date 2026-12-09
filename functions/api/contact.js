const SECURITY_HEADERS = {
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store",
  "x-content-type-options": "nosniff",
  "referrer-policy": "no-referrer",
  "x-frame-options": "DENY",
  "permissions-policy": "camera=(), microphone=(), geolocation=()",
};

const json = (body, status = 200, extra = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...SECURITY_HEADERS, ...extra },
  });

const cleanSingleLine = (value) => String(value || "").replace(/[\r\n]+/g, " ").trim();
const validEmail = (value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);

export async function onRequestPost({ request, env }) {
  try {
    const form = await request.formData();

    if (form.get("website")) {
      return json({ ok: true, message: "Thanks. Your message was sent." });
    }

    const name = cleanSingleLine(form.get("name"));
    const email = cleanSingleLine(form.get("email")).toLowerCase();
    const message = String(form.get("message") || "").trim();
    const token = String(form.get("cf-turnstile-response") || "");

    if (!name || name.length > 100 || !validEmail(email) || email.length > 254 || message.length < 10 || message.length > 4000) {
      return json({ ok: false, message: "Please check the form and complete every field." }, 400);
    }
    if (!token) return json({ ok: false, message: "Please complete the security verification." }, 400);
    if (!env.TURNSTILE_SECRET_KEY) return json({ ok: false, message: "Contact service is temporarily unavailable." }, 503);

    const verifyBody = new FormData();
    verifyBody.append("secret", env.TURNSTILE_SECRET_KEY);
    verifyBody.append("response", token);
    const ip = request.headers.get("CF-Connecting-IP");
    if (ip) verifyBody.append("remoteip", ip);

    const verifyResponse = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      body: verifyBody,
    });
    if (!verifyResponse.ok) return json({ ok: false, message: "Security verification could not be completed. Please try again." }, 502);

    const verification = await verifyResponse.json();
    if (!verification.success) {
      console.warn("Turnstile rejected contact submission", { errorCodes: verification["error-codes"] || [] });
      return json({ ok: false, message: "Verification expired or failed. Please try again." }, 400);
    }

    const mailerUrl = String(env.CONTACT_WEBHOOK_URL || "").trim();
    if (!mailerUrl || !mailerUrl.startsWith("https://") || !env.MAILER_SHARED_SECRET) {
      console.error("Contact delivery configuration incomplete", {
        hasMailerUrl: Boolean(mailerUrl),
        hasMailerSecret: Boolean(env.MAILER_SHARED_SECRET),
      });
      return json({ ok: false, message: "Contact service is temporarily unavailable." }, 503);
    }

    const delivery = await fetch(mailerUrl, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${env.MAILER_SHARED_SECRET}`,
      },
      body: JSON.stringify({ name, email, message }),
    });

    let deliveryBody = null;
    try { deliveryBody = await delivery.json(); } catch {}

    if (!delivery.ok) {
      console.error("Mail delivery rejected", { status: delivery.status });
      return json({ ok: false, message: deliveryBody?.message || "Message could not be sent. Please try again." }, 502);
    }

    return json({ ok: true, message: "Thanks. Your message was sent." });
  } catch (error) {
    console.error("Unhandled contact error", { message: error instanceof Error ? error.message : "unknown" });
    return json({ ok: false, message: "Something went wrong. Please try again." }, 500);
  }
}

export function onRequest(context) {
  if (context.request.method !== "POST") {
    return json({ ok: false, message: "Method not allowed." }, 405, { allow: "POST" });
  }
  return onRequestPost(context);
}
