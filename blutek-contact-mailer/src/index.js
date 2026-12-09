const json = (body, status = 200) =>
	new Response(JSON.stringify(body), {
		status,
		headers: {
			"content-type": "application/json; charset=utf-8",
			"cache-control": "no-store",
		},
	});

const safeEqual = (a, b) => {
	const left = new TextEncoder().encode(a);
	const right = new TextEncoder().encode(b);

	if (left.length !== right.length) return false;

	let difference = 0;
	for (let i = 0; i < left.length; i++) {
		difference |= left[i] ^ right[i];
	}
	return difference === 0;
};

const cleanHeader = (value) =>
	String(value || "")
		.replace(/[\r\n]+/g, " ")
		.trim();

const escapeHtml = (value) =>
	String(value)
		.replaceAll("&", "&amp;")
		.replaceAll("<", "&lt;")
		.replaceAll(">", "&gt;")
		.replaceAll('"', "&quot;")
		.replaceAll("'", "&#039;");

export default {
	async fetch(request, env) {
		if (request.method !== "POST") {
			return json({ ok: false, message: "Method not allowed." }, 405);
		}

		const providedSecret = request.headers.get("authorization") || "";
		const expectedSecret = `Bearer ${env.MAILER_SHARED_SECRET || ""}`;

		if (
			!env.MAILER_SHARED_SECRET ||
			!safeEqual(providedSecret, expectedSecret)
		) {
			return json({ ok: false, message: "Unauthorized." }, 401);
		}

		const contentType = request.headers.get("content-type") || "";
		if (!contentType.includes("application/json")) {
			return json({ ok: false, message: "JSON request required." }, 415);
		}

		let payload;
		try {
			payload = await request.json();
		} catch {
			return json({ ok: false, message: "Invalid JSON." }, 400);
		}

		const name = cleanHeader(payload.name);
		const email = cleanHeader(payload.email).toLowerCase();
		const message = String(payload.message || "").trim();
		const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

		if (
			!name ||
			name.length > 100 ||
			!emailPattern.test(email) ||
			email.length > 254 ||
			message.length < 10 ||
			message.length > 4000
		) {
			return json({ ok: false, message: "Invalid submission." }, 400);
		}

		const text = [
			"New BLUTEK website inquiry",
			"",
			`Name: ${name}`,
			`Email: ${email}`,
			"",
			"Message:",
			message,
		].join("\n");

		const html = `
			<h1>New BLUTEK website inquiry</h1>
			<p><strong>Name:</strong> ${escapeHtml(name)}</p>
			<p><strong>Email:</strong> ${escapeHtml(email)}</p>
			<h2>Message</h2>
			<p>${escapeHtml(message).replaceAll("\n", "<br>")}</p>
		`;

		if (!env.CONTACT_DESTINATION) {
			console.error("CONTACT_DESTINATION is missing");
			return json({ ok: false, message: "Message delivery failed." }, 503);
		}

		try {
			const result = await env.EMAIL.send({
				to: env.CONTACT_DESTINATION,
				from: "website@bluteksolutions.com",
				subject: `New website inquiry from ${name}`,
				text,
				html,
				replyTo: email,
			});

			return json({
				ok: true,
				message: "Message delivered.",
				messageId: result.messageId,
			});
		} catch (error) {
			console.error("Email delivery failed", error);
			return json(
				{ ok: false, message: "Message delivery failed." },
				502,
			);
		}
	},
};
