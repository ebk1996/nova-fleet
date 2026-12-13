export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/health") {
      return Response.json({
        ok: true,
        app: "bidworld-nexus",
        version: "1.0.0"
      });
    }

        if (url.pathname === "/contact" && request.method === "POST") {
          if (!env.EMAIL || !env.CONTACT_FROM) {
            return Response.json({
              ok: false,
              message: "Email service or verified sender is not configured"
            }, { status: 503 });
          }

          try {
            const data = await request.json();
            const name = String(data.name || "").trim().slice(0, 120);
            const email = String(data.email || "").trim().slice(0, 254);
            const subject = String(data.subject || "Website contact").trim().slice(0, 180);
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
              to: "thebigbadwolf669@gmail.com",
              replyTo: email,
              subject: `[NOVA Contact] ${subject}`,
              text: `Application: ${bidworld-nexus}
    Name: ${name}
    Email: ${email}

    ${message}`,
              html: `<h2>New contact message</h2>
                <p><b>Application:</b> ${bidworld-nexus}</p>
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

    return Response.json({
      name: "BidWorld Nexus",
      status: "scaffold",
      health: "/health"
    });
  }
};
