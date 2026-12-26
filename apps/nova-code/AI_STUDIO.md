# Syntax AI Studio

Route: `/ai-studio/` on the Syntax Worker.

## Runtime model

- Browser-side client connects directly to the user's own Ollama instance at `http://127.0.0.1:11434`.
- No model prompts or responses are sent through the NOVA Worker or Platform API.
- The model selector discovers installed models from `GET /api/tags`; chat uses `POST /api/chat`.
- The UI highlights DeepSeek English, Hermes 3, Phi-4 Mini, and Llama 3.2 3B, while allowing any other installed Ollama model to be selected.
- Each user must install/run Ollama locally and configure `OLLAMA_ORIGINS=https://code.novacode.win` before starting the service. Do not expose port 11434 to the public internet.
- Project files are stored in browser localStorage and are not synced to an account.

## Sandbox

The HTML/CSS/JavaScript editor runs previews in an iframe with `sandbox="allow-scripts"`, no same-origin permission, and a restrictive CSP that blocks network requests, forms, remote assets, and base URL changes. It is a browser preview, not an operating-system terminal or a secure execution environment for unknown code.

## Operational notes

- This is a local-inference feature; NOVA does not pay per-token inference costs for a user's local models.
- A future hosted inference tier would require a separately provisioned inference provider, per-user authentication, usage metering, quotas, and abuse controls. Do not route user requests through a developer's personal workstation.
- Browser support for localhost requests and CORS varies. If connection fails, restart Ollama with the configured origin and check browser console errors.
