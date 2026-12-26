export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/health") {
      return Response.json({
        ok: true,
        app: "nova-fleet",
        version: "1.0.0"
      });
    }

    if (url.pathname.startsWith("/api/")) {
      const configuredApi = String(env.PLATFORM_API_URL || "").trim();
      if (!configuredApi) return Response.json({ error: "platform_api_not_configured" }, { status: 503 });
      let apiBase;
      try {
        apiBase = new URL(configuredApi);
        if ((apiBase.protocol !== "https:" && !(apiBase.protocol === "http:" && ["localhost", "127.0.0.1"].includes(apiBase.hostname))) || apiBase.username || apiBase.password || apiBase.search || apiBase.hash) throw new Error("invalid_platform_api_url");
      } catch {
        return Response.json({ error: "platform_api_configuration_invalid" }, { status: 503 });
      }
      try {
        const upstream = new URL(url.pathname + url.search, apiBase);
        const response = await fetch(new Request(upstream, request));
        const headers = new Headers(response.headers);
        headers.set("Cache-Control", "no-store");
        return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
      } catch (error) {
        console.error("Platform API proxy failed:", error?.code || "PLATFORM_API_ERROR");
        return Response.json({ error: "platform_api_unavailable" }, { status: 503 });
      }
    }

        if (url.pathname === "/contact" && request.method === "POST") {
          if (!env.EMAIL || !env.CONTACT_FROM || !env.CONTACT_TO) {
            return Response.json({
              ok: false,
              message: "Email service or verified sender is not configured"
            }, { status: 503 });
          }

          try {
            if (!env.NOVA_CONTACT_LIMITER || typeof env.NOVA_CONTACT_LIMITER.limit !== "function") {
              return Response.json({ ok: false, message: "Contact protection is not configured" }, { status: 503 });
            }

            const sourceIp = request.headers.get("cf-connecting-ip");
            if (!sourceIp) {
              return Response.json({ ok: false, message: "Unable to identify request source" }, { status: 503 });
            }

            let rateLimitResult;
            try {
              rateLimitResult = await env.NOVA_CONTACT_LIMITER.limit({ key: `contact:${sourceIp}` });
            } catch (rateLimitError) {
              console.error("Contact rate-limit check failed:", rateLimitError?.code || "RATE_LIMIT_ERROR");
              return Response.json({ ok: false, message: "Contact service temporarily unavailable" }, { status: 503 });
            }

            if (!rateLimitResult || typeof rateLimitResult.success !== "boolean") {
              return Response.json({ ok: false, message: "Contact protection unavailable" }, { status: 503 });
            }

            if (!rateLimitResult.success) {
              return Response.json(
                { ok: false, message: "Too many contact submissions. Please try again later." },
                { status: 429, headers: { "Retry-After": "60" } }
              );
            }

            const contentType = request.headers.get("content-type") || "";
            if (contentType && !/^application\/json(?:\s*;|$)/i.test(contentType)) {
              return Response.json({ ok: false, message: "Content-Type must be application/json" }, { status: 415 });
            }

            const contentLength = Number(request.headers.get("content-length") || 0);
            if (contentLength > 16384) {
              return Response.json({ ok: false, message: "Request body too large" }, { status: 413 });
            }

            const rawBody = await request.text();
            if (new TextEncoder().encode(rawBody).byteLength > 16384) {
              return Response.json({ ok: false, message: "Request body too large" }, { status: 413 });
            }

            let data;
            try {
              data = JSON.parse(rawBody);
            } catch {
              return Response.json({ ok: false, message: "Invalid JSON request body" }, { status: 400 });
            }

            if (!data || typeof data !== "object" || Array.isArray(data)) {
              return Response.json({ ok: false, message: "Invalid request body" }, { status: 400 });
            }
            const name = String(data.name || "").trim().slice(0, 120);
            const email = String(data.email || "").trim().slice(0, 254);
            const subject = String(data.subject || "Website contact").replace(/[\r\n]+/g, " ").replace(/[\u0000-\u001F\u007F]/g, "").trim().slice(0, 180) || "Website contact";
            const message = String(data.message || "").trim().slice(0, 8000);
            const website = String(data.website || "").trim();

            if (website) {
              return Response.json({ ok: true });
            }

            if (!name || !message ||
                !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
              return Response.json({
                ok: false, message: "Please provide a valid name, email and message."
              }, { status: 400 });
            }

            const safe = value => value.replace(/[&<>"']/g, c => ({
              "&": "&amp;", "<": "&lt;", ">": "&gt;",
              '"': "&quot;", "'": "&#39;"
            })[c]);

            await env.EMAIL.send({
              from: env.CONTACT_FROM,
              to: env.CONTACT_TO,
              replyTo: email,
              subject: `[NOVA Contact] ${subject}`,
              text: `Application: "nova-fleet"
    Name: ${name}
    Email: ${email}

    ${message}`,
              html: `<h2>New contact message</h2>
                <p><b>Application:</b> "nova-fleet"</p>
                <p><b>Name:</b> ${safe(name)}</p>
                <p><b>Email:</b> ${safe(email)}</p>
                <p><b>Message:</b></p>
                <p>${safe(message).replace(/\n/g, "<br>")}</p>`
            });

            return Response.json({ ok: true, message: "Message sent." });
          } catch (error) {
            console.error("Contact delivery failed:", error?.code || "EMAIL_ERROR");
            return Response.json({
              ok: false, message: "Message delivery failed. Please try again later."
            }, { status: 503 });
          }
    }

    // Serve the Launchpad and app dashboards from the configured Workers Assets binding.
    // This must be the fallback after API/health/contact routes, otherwise every
    // browser page request is answered with the scaffold JSON below.
    if (env.ASSETS && typeof env.ASSETS.fetch === "function") {
      return env.ASSETS.fetch(request);
    }

    return Response.json({
      error: "static_assets_unavailable",
      message: "The Launchpad static assets binding is not configured."
    }, { status: 503 });
  }
};
