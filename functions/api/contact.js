const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
    },
  });

const cleanSingleLine = (value) =>
  String(value || "")
    .replace(/[\r\n]+/g, " ")
    .trim();

const validEmail = (email) =>
  /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

export async function onRequestPost({ request, env }) {
  try {
    const form = await request.formData();

    /*
     * Quietly accept honeypot submissions so automated bots do not
     * receive useful feedback.
     */
    if (form.get("website")) {
      return json({
        ok: true,
        message: "Thanks. Your message was sent.",
      });
    }

    const name = cleanSingleLine(form.get("name"));
    const email = cleanSingleLine(form.get("email")).toLowerCase();
    const message = String(form.get("message") || "").trim();
    const turnstileToken = String(
      form.get("cf-turnstile-response") || "",
    );

    if (
      !name ||
      name.length > 100 ||
      !validEmail(email) ||
      email.length > 254 ||
      message.length < 10 ||
      message.length > 4000
    ) {
      return json(
        {
          ok: false,
          message: "Please check the form and complete every field.",
        },
        400,
      );
    }

    if (!turnstileToken) {
      return json(
        {
          ok: false,
          message: "Please complete the security verification.",
        },
        400,
      );
    }

    if (!env.TURNSTILE_SECRET_KEY) {
      console.error("TURNSTILE_SECRET_KEY is missing");

      return json(
        {
          ok: false,
          message: "Security verification is not configured.",
        },
        503,
      );
    }

    /*
     * Validate the Turnstile token on the server.
     */
    const verifyBody = new FormData();
    verifyBody.append("secret", env.TURNSTILE_SECRET_KEY);
    verifyBody.append("response", turnstileToken);

    const connectingIp = request.headers.get("CF-Connecting-IP");

    if (connectingIp) {
      verifyBody.append("remoteip", connectingIp);
    }

    const verificationResponse = await fetch(
      "https://challenges.cloudflare.com/turnstile/v0/siteverify",
      {
        method: "POST",
        body: verifyBody,
      },
    );

    if (!verificationResponse.ok) {
      console.error("Turnstile Siteverify HTTP failure", {
        status: verificationResponse.status,
      });

      return json(
        {
          ok: false,
          message: "Security verification could not be completed.",
        },
        502,
      );
    }

    const verification = await verificationResponse.json();

    if (!verification.success) {
      console.warn("Turnstile validation rejected", {
        errorCodes: verification["error-codes"] || [],
      });

      return json(
        {
          ok: false,
          message: "Verification failed. Please refresh and try again.",
        },
        400,
      );
    }

    /*
     * Confirm the private mail-service configuration exists.
     */
    const mailerUrl = String(env.CONTACT_WEBHOOK_URL || "").trim();

    if (!mailerUrl) {
      console.error("CONTACT_WEBHOOK_URL is missing");

      return json(
        {
          ok: false,
          message: "Contact delivery is not configured.",
        },
        503,
      );
    }

    if (!mailerUrl.startsWith("https://")) {
      console.error("CONTACT_WEBHOOK_URL is not HTTPS");

      return json(
        {
          ok: false,
          message: "Contact delivery configuration is invalid.",
        },
        503,
      );
    }

    if (!env.MAILER_SHARED_SECRET) {
      console.error("MAILER_SHARED_SECRET is missing");

      return json(
        {
          ok: false,
          message: "Contact authentication is not configured.",
        },
        503,
      );
    }

    console.log("Calling BLUTEK mail Worker", {
      configured: true,
    });

    /*
     * Deliver the validated message to the protected mail Worker.
     */
    let mailerResponse;

    try {
      mailerResponse = await fetch(mailerUrl, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "authorization": `Bearer ${env.MAILER_SHARED_SECRET}`,
        },
        body: JSON.stringify({
          name,
          email,
          message,
        }),
      });
    } catch (error) {
      console.error("Could not reach BLUTEK mail Worker", {
        message:
          error instanceof Error ? error.message : "Unknown fetch error",
      });

      return json(
        {
          ok: false,
          message: "The message service could not be reached.",
        },
        502,
      );
    }

    let mailerResult = null;

    try {
      mailerResult = await mailerResponse.json();
    } catch {
      console.error("Mail Worker returned a non-JSON response", {
        status: mailerResponse.status,
      });
    }

    console.log("BLUTEK mail Worker response", {
      status: mailerResponse.status,
      ok: mailerResponse.ok,
    });

    if (!mailerResponse.ok) {
      return json(
        {
          ok: false,
          message:
            mailerResult?.message ||
            "Message delivery failed. Please try again later.",
        },
        mailerResponse.status >= 400 &&
        mailerResponse.status <= 599
          ? mailerResponse.status
          : 502,
      );
    }

    return json({
      ok: true,
      message: "Thanks. Your message was sent.",
    });
  } catch (error) {
    console.error("Unhandled contact-function error", {
      message:
        error instanceof Error ? error.message : "Unknown function error",
    });

    return json(
      {
        ok: false,
        message: "Something went wrong. Please try again later.",
      },
      500,
    );
  }
}

export function onRequest(context) {
  if (context.request.method !== "POST") {
    return json(
      {
        ok: false,
        message: "Method not allowed.",
      },
      405,
    );
  }

  return onRequestPost(context);
}
