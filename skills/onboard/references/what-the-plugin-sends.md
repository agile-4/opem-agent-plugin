# What the plugin sends, and when

Nothing of its own. The plugin is Markdown your coding agent reads on your machine, with no file that runs: where a check needs a small script, a reference carries its text and the agent saves it to a file and runs it, asking first as for any command. It holds no credentials and asks for none; a connection to Opem's MCP server is an OAuth token your agent keeps for you, made only when you sign in and consent.

The only network calls it ever makes are the ones you ask for, to your own project:

| Call | When | What it carries |
|---|---|---|
| `GET <base url>/api/v1/widget/config` (`https://support.opem.app` unless your snippet names another host) | `install`'s `verify-config.sh`, `troubleshoot`'s `diagnose.sh` | Your publishable key and your site's origin, as the widget sends them, and `X-Opem-Probe: 1` so the check is not counted as a page load |
| `HEAD <your page>` | `diagnose.sh` with a page URL | Nothing but the request |
| `PUT /api/v1/manage/knowledge/documents` | the sync script you copy into your repository, run by you or your CI | Your documents and your secret key, from your own environment |
| `POST <your endpoint>` | `sign-test-delivery.mjs`, to your own local server | A sample body signed with a test secret you choose |
| `POST https://support.opem.app/api/v1/mcp` | every tool call, once you have connected the Opem MCP server (sign in, choose the organisation, consent) | The OAuth token your agent holds for the connection, and the tool's arguments: a project name, an origin, widget settings, or for `sync_knowledge_documents` the documents' paths and content. Every write is audit-logged on Opem's side by id, never by content; revoke the connection from Settings > Agents |

A secret a tool returns (a secret key `sk_`, a verification secret `vs_`, a webhook's `whsec_` secret) passes through the agent: the agent sees the value once, writes it to your git-ignored environment file and never echoes it, but the value stays in the session transcript. Before making one, the skills offer the other way once: you create it on the dashboard's Configuration page (the Keys, Identity or Webhooks tab) and paste it into your environment file yourself, so no agent sees it.

Nothing is sent when the plugin is installed or when a skill is read. The plugin stores no record of what you ask it and writes no file outside your project unless you ask. Removing it (`claude plugin uninstall opem@opem`, or from Codex's `/plugins`) changes nothing in your Opem project.
