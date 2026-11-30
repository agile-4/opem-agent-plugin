---
name: identify
description: "Use when the developer wants Opem to know who the signed-in user is: Opem.identify and Opem.reset, unverified people in the inbox, why the widget shows an unsigned person only the requests from the same browser, HMAC signing, the verification secret (vs_), the Require signed identities and Trust unsigned roles switches, roles and signedAt, the errors identity_required, identity_signature_required or identity_signature_invalid, or a signing sample in Node.js (with @opem/node or node:crypto), Python, Ruby, PHP, Go, C# or Java."
---

# Tell the widget who the person is

After the person signs in to the developer's app, the page calls `Opem.identify()` with the app's own id for them and, if known, their email and name. Opem then keeps one record per id in the project. That one browser call is all a first install needs, on every plan. Anyone can type `Opem.identify()` into a console, though, so Opem marks an unsigned person unverified, shows them in the widget only the requests sent from the same browser (every reply also goes by email), and trusts an identity, with all the person's requests on every device, only when the developer's server has signed it with the project's verification secret.

## First: is Opem connected?

Look for the Opem tools (`whoami`, `list_projects`). If the only Opem tool is `authenticate`, call it now and wait for the developer to sign in and consent; then call `whoami`. Only when the server cannot be connected, follow the dashboard path below.

## Stop at the chosen step

Do the steps the developer chose (their answers to the how-far questions the `onboard` and `install` skills ask, or what they asked for) and no further. When the next step would add a dependency, a file to the repository, a key, a workflow or a switch they did not ask for, name it as the next offer and stop. If nothing has been chosen yet, ask before the first such step.

## Step 1: the browser call

1. **Identify after sign-in:** call `Opem.identify({ id, email, name })` once the widget has loaded and the person is signed in, with the app's own stable id for them. Call `Opem.reset()` when they sign out. The browser sample is in [signing.md](references/signing.md).
2. **No server needed yet:** this works on every plan while the project's "Require signed identities" switch is off, which is the default for a new project (projects that were on a paid plan when signing became optional have it on). `list_projects` gives each project's switch as `requireIdentityVerification`; read it before promising the browser call alone is enough. The inbox marks those people unverified, an unverified call never changes the email or name Opem has stored for the person, and the widget shows them only the requests sent from the same browser, under a line saying requests from another browser are not shown and replies arrive by email. It keeps a random device token in the browser for that (`opem:<project key>:device`), which `Opem.reset()` removes.
3. **Check:** load a page signed in and open the widget's Your requests tab; the requests sent from this browser are listed. A request sent from another browser shows only once the identity is signed (step 2). A refused identity shows `[Opem] The identity passed to identify() was refused (<code>)` in the console and the widget carries on as an anonymous visitor where the project allows them. The three codes are in [errors.md](references/errors.md).

## Step 2: harden, when Opem should trust the id

An unsigned id can be forged: anyone who knows a person's id can send a request as them, though it shows them nothing the person raised elsewhere, and the inbox marks such a request "Unsigned" when the person is verified. Signing also shows each person all their requests on every device. When either matters, sign on the server and then switch signing on. This step adds a secret, server code and a switch, so take it only when the developer chose signed identities; after step 1 alone, name it as the next offer and stop.

- **Where the signature is made:** on the server, never in the browser. The verification secret starts with `vs_`. It belongs in the server's environment (`OPEM_VERIFICATION_SECRET`), never in code, the repository or a chat.
- **What is signed:** HMAC-SHA256 over the id, a newline and the email in lower case (nothing after the newline without an email). Lowercase hex. [canonical-string.md](references/canonical-string.md) has the exact string and worked examples.
- **A signature that is sent must be right,** whatever the switch says: a wrong one is refused with `identity_signature_invalid`.

1. **The verification secret.** Before the first `create_key` for it, offer the choice once, unless the developer has already answered it in this conversation: the connection creates the secret and the agent sees its value once (it writes it to the git-ignored environment file and never echoes it, but the value stays in the session transcript), or the developer creates it on the project's Configuration page, Identity tab, and pastes it into the environment file themselves, so no agent sees it. When the connection makes it: `create_key` for a verification secret, which needs the connection's `keys` permission (without it the tool answers `forbidden`). The value is in the result once: write it to the server's git-ignored environment file as `OPEM_VERIFICATION_SECRET` in the same step and never echo it.
2. **Server:** add a signing function with `signIdentity` from `@opem/node`, or the `node:crypto` sample when the app has no other use for the package, or the sample for the server's language; all are in [signing.md](references/signing.md). Read the secret from the environment. Return `signature` to the page, for example as data rendered into the HTML or from an endpoint only signed-in users can call.
3. **Browser:** pass it on: `Opem.identify({ id, email, name, signature })`. Those people are verified in the inbox from their next call. In the browser's network tab the identity is request headers on `PUT /api/v1/widget/me` and every identified call after it (`X-Opem-User`, `X-Opem-Email`, `X-Opem-Roles`, `X-Opem-Signed-At`, `X-Opem-Signature`). The widget also sends `X-Opem-Device` with every identified call, signed or not, so that a site that stops signing keeps each person's history on the browsers they used; with a valid signature the server does not need it, and the person sees all their requests on every device. Seeing it beside `X-Opem-Signature` does not mean the signature was ignored.
4. **Switch it on once every deployment signs.** The secret is an environment variable per environment (local, preview or QA, production), and a build without `OPEM_VERIFICATION_SECRET` identifies everyone unsigned, which the switch refuses with `identity_signature_required`: people on that deployment fall back to anonymous visitors, and with anonymous Ask off nobody there can ask. So set the variable in each environment first, deploy each one, and only then `set_identity_verification` with `required: true` turns on "Require signed identities", on any plan. [verification-toggle.md](references/verification-toggle.md) has what each setting does.
5. **Prove the signing code** with the known-answer vectors before blaming the secret. `--vectors` proves the script against the vectors, not the developer's code. The developer's own helper is proven by calling it with the vectors' secret (`secret` in [identity-vectors.json](references/identity-vectors.json), `vs_test_secret`) and a vector's id, email, roles and `signedAt`, and comparing what it returns with that vector's `signature`. For the `node:crypto` sample saved as `lib/opem.ts`, this prints `c92adf4e3c1f372d4dfdf0d83c7cb1ed8d70a3a99f622a7dcc9304f89218e74c`, the first vector's signature:

   ```sh
   OPEM_VERIFICATION_SECRET=vs_test_secret npx tsx -e '
     import { opemSignature } from "./lib/opem.ts";
     console.log(opemSignature("user-1", "Jane@Example.COM", ["owner", "billing"], 1793318400));'
   ```

   The script's three forms:

   ```sh
   node check-signature.mjs --vectors <path to identity-vectors.json>
   OPEM_VERIFICATION_SECRET=vs_test_secret node check-signature.mjs user-1 Jane@Example.COM owner,billing 1793318400
   OPEM_VERIFICATION_SECRET=vs_test_secret node check-signature.mjs user-1 Jane@Example.COM owner,billing 1793318400 --expect <signature from the server>
   ```

   The plugin holds no executable file, so save the script first: it is the block in [check-signature.md](references/check-signature.md), written unchanged to `check-signature.mjs` in a scratch directory outside the repository (a temporary directory is fine), and run from there. The first form takes the path of the vectors file, `references/identity-vectors.json` in this skill (in Claude Code, `${CLAUDE_SKILL_DIR}/references/identity-vectors.json`). The second form prints the canonical string and the signature for any inputs, so the developer can compare their server's output line by line. The third takes the signature the developer's server produced for the same inputs and prints `match`, or names the usual mistake that explains the difference (the email not lower-cased, the roles not sorted, roles without the `signedAt` line or `signedAt` in milliseconds, a trailing newline, no newline after the id, the id alone, base64 or upper-case hex), or says no known mistake matches, which leaves a different secret (rotated, or another project's or environment's) or an id or email that differ from what the page sends. A signature is not a secret, so it may go on the command line; the script reads the secret from the environment, never from the command line. With the real secret, export it in the developer's shell or run the script from the server's environment rather than typing it into a command.

## Without the connection

When the MCP server cannot be connected, the project's Configuration page, Identity tab, in the dashboard holds the "Require signed identities" switch (every plan, off by default for a new project) and the verification secret (`vs_`, shown once, with Rotate). Step 1 needs neither. For step 2 the developer creates the secret there and copies it into the server's environment file themselves, never into the chat, and turns the switch on there once every deployment has the secret and signs. The rest is the same.

## Roles

**Roles are a Professional and Enterprise feature.** Before suggesting roles at all, or writing any roles code, read `get_plan`'s `accessByRole`, true on Professional and Enterprise (without the connection, the plan on the dashboard's Billing page). On Free and Basic the page may send roles, but they open no document, signed or not: signed roles are kept on the person for staff to see, unsigned roles are dropped before anything is stored, and the browser console says once `[Opem] roles were ignored: roles come with the Professional and Enterprise plans; the project's plan does not include them.` The "Trust unsigned roles" switch is not offered there (the Identity tab reads "Roles sent with an identity count on Professional and Enterprise."), and `set_identity_verification` with `trustUnsignedRoles: true` answers `403` `plan_limit_reached`. On those plans, say that roles come with Professional and Enterprise, and stop.

On Professional and Enterprise, roles decide which of the developer's documents the assistant may read for the person (the `knowledge-sync` skill tags them), and staff see them on the person's card in the inbox. There are two ways to send them.

**Put the roles the app sends on the project's list.** The project keeps a list of the roles its app sends (the Knowledge page's Roles tab), and a document or section tagged with a role that is not on it syncs with an `access-unlisted-role` warning. When the app sends roles, read `list_roles` and call `set_roles` with the whole list each time: the roles to keep plus the ones the app sends, since it replaces the list. It needs the connection's `configure` permission, an owner or admin, and Professional or Enterprise (else `plan_limit_reached`); role names are lower-case letters, digits, `_` and `-`, at most 40 characters, at most 50 on the list. The list only names roles: no document's or section's tags change. Without the connection, the developer adds them on the Knowledge page's Roles tab, or a server or CI script keeps the list with the project's secret key: `GET` then `PUT /api/v1/manage/knowledge/roles` with `{ "roles": [...] }`, the whole list each time (Professional and Enterprise).

**Signed (the default, and the safe one).**

- Send `roles` with `signedAt` (unix seconds) and sign both: `Opem.identify({ id, email, name, roles, signedAt, signature })`. With roles the signed string gains two lines, the roles sorted and comma-joined, then `signedAt` ([canonical-string.md](references/canonical-string.md)).
- **Signed roles lapse a day after `signedAt`,** so sign on each page render, not once at sign-in. The call stays verified and reads as a person with no roles until the page signs again. An identity without roles has no `signedAt` and does not lapse.

**Unsigned, with "Trust unsigned roles" on.** For an app with no server to sign on, or while the developer accepts the risk: `Opem.identify({ id, email, name, roles })`, no `signedAt` and no `signature`.

- **What they open:** with the project's "Trust unsigned roles" switch on, the roles are kept on the person, shown in the inbox as "Unverified", and open the documents tagged for them, exactly as signed roles do. They need no `signedAt` and do not lapse.
- **The risk, said plainly to the developer before switching it on:** anyone who has the publishable key (it is in every page) can call `Opem.identify()` from a browser console with any role and read every document tagged for that role. Use it only for documents the developer would not mind such a person reading; sign the identity when that matters.
- **Switching it on** (Professional and Enterprise; on Free and Basic the answer is `plan_limit_reached`): connected, `set_identity_verification` with `trustUnsignedRoles: true` (it leaves "Require signed identities" as it is; `required` and `trustUnsignedRoles` can be sent together). Without the connection, the Identity tab of the project's Configuration page has the switch under "Require signed identities". It cannot be switched on while "Require signed identities" is on, since no unsigned identity is accepted then. `list_projects` gives each project's `trustUnsignedRoles` beside `requireIdentityVerification`, and `get_widget_settings` gives both as `identity.trustUnsignedRoles` and `identity.required`.
- **With the switch off** (the default) on Professional and Enterprise, an unsigned identity with roles is still accepted as the person, unverified, with the roles dropped, and the browser console says once: `[Opem] roles were ignored: the project does not trust unsigned roles. Sign the identity, or switch Trust unsigned roles on.`

## Common mistakes

Signing in the browser; lower-casing the email on one side only; sorting roles on one side only; signing `roles` without `signedAt` (the console says `signedAt is needed with a signature when roles are sent`); a server clock more than five minutes fast; a rotated secret still in an old environment; switching "Require signed identities" on before every deployment (local, preview or QA, production) has `OPEM_VERIFICATION_SECRET` set and signs, so a build without it identifies everyone unsigned and is refused; sending unsigned roles and expecting them to count while "Trust unsigned roles" is off; writing roles code on Free or Basic, where no role opens a document.

## References

- [signing.md](references/signing.md): passing the identity from the browser, and signing it in Node.js (with `@opem/node`, or `node:crypto` and no package), Python, Ruby, PHP, Go, C# and Java
- [canonical-string.md](references/canonical-string.md): the exact string that is signed, with worked examples
- [verification-toggle.md](references/verification-toggle.md): the "Require signed identities" and "Trust unsigned roles" switches, off and on
- [errors.md](references/errors.md): the three `identity_*` error codes and their causes, and the identity headers in the browser's network tab
- [identity-vectors.json](references/identity-vectors.json): known-answer test vectors for the signature
