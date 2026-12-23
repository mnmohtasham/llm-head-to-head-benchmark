# Security

## Reporting a vulnerability

Please report security problems privately through GitHub: open the repository's **Security** tab
and choose **Report a vulnerability**. Do not open a public issue for them. Say what an attacker
can do, what they need (for example a device on the same network, or a web page the user visits),
and how to reproduce it.

Only the latest release on `main` gets security fixes.

## What Model Duel is built for

Model Duel is a single-user app for a network you trust, such as your home or office. It runs on
one computer and talks to Unsloth Studio, LM Studio, Ollama, OpenAI-compatible servers, cloud
providers and, when you ask, a results service. It keeps your machines' API keys, cloud API keys, a results-service token and a signing
key in its data folder.

It protects against:

- **Other devices on your network**, once you set `DUEL_PASSWORD`: every route but the health
  check needs a signed session cookie, and repeated wrong passwords are slowed down, per address
  (an IPv6 /64 counts as one) and across all addresses. Signing out ends that session wherever its
  cookie is, and the event streams open at that moment. Without a password, keep the app on this computer only, which is the default for both
  `npm start` and Docker; on Linux, Docker Engine 28 or newer, since older versions let devices on
  the same network segment reach a container's own address.
- **Web pages you visit**: requests addressed to unknown host names are refused (DNS rebinding),
  requests that change anything are refused when the browser says another site made them, the
  session cookie is SameSite=Strict, and a strict Content-Security-Policy stops other sites framing
  the page.
- **Keys going astray**: keys never reach the browser, the logs, result files or exports, even
  when a server echoes them back, and a saved key goes only to the address it was saved with.
- **Hostile or broken servers**: answers from machines, providers and the results service are read
  with size limits, never rendered as HTML in the app's own page, and kept out of spreadsheet
  formulas and Markdown markup and links in exports. A race keeps a bounded amount of raw events,
  so a server that streams without end cannot make a race too large to save. Reading an answer takes
  time in proportion to its length, whatever is in it.
- **Code a model wrote**: an HTML page in an answer runs only when you press **Run the pages**,
  and then as a stranger. Its frame is sandboxed and the page is served with a
  Content-Security-Policy of its own that repeats the sandbox, so it has an origin of its own even
  when opened in a tab: it cannot read the app, holds no cookie, cannot navigate or open windows,
  and can connect to nothing but the public module CDNs it may load scripts from. The app accepts
  messages only from its own frames and treats every field as untrusted.

- **Graded code**: a coding answer's Python runs in Pyodide (CPython compiled to WebAssembly),
  in a child process started with Node's permission model (`--permission`: reads of Pyodide's own
  files only, no writes, no child processes, workers or addons), with
  `--disallow-code-generation-from-strings`, an empty environment, the Python-to-JavaScript
  modules unregistered and the network globals removed, and a 10-second limit that kills it. The
  tests in `server/test/grader.test.ts` try the known ways out: files, processes, sockets, the `js`
  module, `run_js` and the Function constructor.

It does not protect against:

- **What a model's page does inside its sandbox.** It can use your processor and graphics card
  until you press **Stop**, and it can load any script the public module CDNs serve.
- **Graded code that finds a new way into JavaScript.** Node 22's permission model has no network
  rule, so such code could make network connections from the controller, though it still could
  read no file of yours and write none. Grade answers only from servers you control.

- **Someone who can read your network traffic.** The app and the local servers speak plain HTTP on
  your network, so passwords and API keys can be read in transit there. For access from outside,
  use a VPN or put the app behind an HTTPS reverse proxy, and set `DUEL_TRUST_PROXY` so the
  sign-in limits see each client and the cookie is marked Secure.
- **Requests the app makes for you.** Whoever can use the app can make it call any http(s)
  address, as a machine or a provider. Put a password on it before opening it to others.
- **Someone who can read the data folder** or runs code as your user: keys are stored readable by
  your user only (mode 600), not encrypted.
- **The machines themselves.** Model Duel sends load options, including extra llama.cpp arguments,
  to the machines you add; whoever can use the app can use them. Add only servers you control.

## Keeping it safe

- Set `DUEL_PASSWORD` before opening the app to your network, and use a long one.
- Keep Node.js (22.23.2 or newer), Docker and the app up to date. Dependabot proposes updates to
  npm packages, the Node image and the CI actions, and CI runs `npm audit` and CodeQL.
- `npm run smoke` checks a running install's security settings: headers, host and cross-site
  refusals, the password, and that no key shows.
