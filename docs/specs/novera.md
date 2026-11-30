# Novera chat — functional specification

**Status:** built, behind the `novera` preview flag (off by default). **The flag must not be turned on
in any environment until the token review in [Auth](#5-auth) is done.**

**Issues:** the feature, [wso2-digital-team-project-management#2423](https://github.com/wso2-enterprise/wso2-digital-team-project-management/issues/2423);
the token review, [#2424](https://github.com/wso2-enterprise/wso2-digital-team-project-management/issues/2424).
Both are under the EPIC [#1596 Implement Novera frontend in OneWSO2](https://github.com/wso2-enterprise/wso2-digital-team-project-management/issues/1596).

**Builds on** the top-bar search ([`search.md`](search.md)).

**Delivered in six PRs**, each building on the one before:

1. Config, the API hook, and this spec.
2. Chat history.
3. Answer rendering and the messages.
4. The composer and the history list.
5. The chat window and the `/novera` page.
6. The ways in from the search.

---

## 1. Purpose

Novera is WSO2's assistant. In One WSO2 it answers questions about WSO2's legal policies and processes
(NDAs, governing law, gifts and hospitality…) and points people to the right One WSO2 app for things
like leave and loans. It is its own app: the webapp sends questions to the agent orchestrator and shows
its answers; it knows nothing about the domains behind it.

## 2. The page (`/novera`)

- **Full screen**, over the rest of One WSO2. The close button (✕, or Esc) goes back to the page the
  user came from, or to the home page when Novera was opened directly. When the page opens, the close
  button's tooltip ("Close Novera — Go back to One WSO2 (Esc)") shows for 4 seconds.
- **History** on the left, the **conversation** in the middle, the **composer** at the bottom. On small
  screens (below `md`) history starts closed, opens over the conversation at full width, and closes
  when a chat is picked or a new one started; New chat and Show history are in the header.
- **An empty chat** shows a greeting and four starter questions.
- **Composer:** Enter sends, Shift+Enter adds a line, at most 2,000 characters. Disabled while Novera
  isn't available; Send is disabled while the text is empty or a question is on its way.
- **Answers** render as text: paragraphs, bullet and numbered lists, headings and `**bold**`. HTML is
  never interpreted. A Markdown link becomes a link only when its target is a One WSO2 path (`/me/leave`);
  it opens in the app. Any other target stays plain text. Each answer has a Copy button.
- **Refusals and errors:** an out-of-scope refusal shows as an info notice; a failed request shows the
  error as an error notice, in the chat.
- **Not available:** when `ONE_WSO2_NOVERA_URL` is unset or `/health` fails, the page says
  "Novera isn't available to you yet." and the composer is disabled.

## 3. Ways in from the search

All behind the `novera` flag:

- A **Novera button** inside the top-bar search pill.
- An **"Ask Novera “…”" row** at the bottom of the search suggestions, below "Show all results".
- On phones, the full-screen search keeps its **Ask Novera** panel.

**The question is handed over in router state only** (`NoveraPageState { q }`), never in the URL. A
question in the URL (`/novera?q=…`) would be sent the moment anyone opened a link to it, with the
reader's token, and stored as their own message. Router state is set only by navigating inside One
WSO2, so an outside link cannot ask Novera anything. A `?q=` in the URL is ignored. The question is
asked once, then removed from the history entry, so a reload or Back does not ask it again.

## 4. Chat history

- Kept in this browser only (`localStorage`), as a convenience, not a record. It can come back empty
  (private window, cleared site data); the chat works the same without it.
- **Per account:** stored under `one.novera.chats.v1.<sub>`. Another account on the same browser never
  sees the first account's chats; history from builds before this (one shared key) is deleted.
- **Wiped on sign-out** (`SIGNING_OUT_EVENT`), for every account on the browser.
- **Validated when loaded:** each chat and message is checked in full; a malformed record is dropped
  and the rest are kept.
- **Kept short:** at most 50 chats; chats untouched for 30 days are dropped when the history loads;
  each chat keeps its latest 100 messages, so one long chat cannot fill the storage quota.
- Grouped in the sidebar by Today, Yesterday, Previous 7 days and Older. A chat can be deleted, except
  while it waits for an answer.

## 5. Auth

- **Calls:** `POST {ONE_WSO2_NOVERA_URL}/chat` with `{ message, session_id?, context: { channel:
  "onewso2_web", timezone } }`, and `GET {ONE_WSO2_NOVERA_URL}/health`. A chat request is not retried:
  each attempt is a full model call.
- **Token:** the user's One WSO2 Asgardeo access token, the same one every One WSO2 backend receives.
  Audience: the One WSO2 client ID; scopes `openid email groups profile`.
- **The orchestrator** verifies it (signature via the Asgardeo JWKS; `exp`, `iss`, `aud`), does not
  send it to the model, store it or log it, and decides what Novera may do on the `onewso2_web` channel.
- **Forwarded, not exchanged:** the orchestrator relays the same token to each MCP it calls, over
  HTTPS. Every MCP it calls therefore holds a token that works against any One WSO2 backend that
  accepts this audience, until it expires.
- **This boundary needs a security review before the flag is turned on** (tracked in the token-review
  issue). Options: a token exchange to a Novera-only audience (or per-MCP audiences), or MCPs that
  accept an orchestrator credential plus a signed user assertion instead.

## 6. Configuration

| Key | Where | What |
|---|---|---|
| `ONE_WSO2_NOVERA_URL` | `config.js` | The agent orchestrator's base URL. Unset: Novera is "not available". |
| `novera` | `ONE_WSO2_PREVIEW_FEATURES` | Turns on the route, the button and the search rows. Off by default. |

Turning Novera on in an environment also needs:

- the orchestrator to allow the One WSO2 origin (CORS) and accept the One WSO2 access token;
- if the host sends a Content-Security-Policy, the orchestrator's origin in its `connect-src`
  (`index.html` sets none).

In development, Vite proxies `/novera-api` to an orchestrator on `localhost:8000`.

## 7. Out of scope

- The orchestrator, its routing, and the MCPs behind it.
- Streaming answers; attachments; sharing chats; history on the server.

## 8. Tests

- `features/novera/api/useNovera.test.tsx`: the request, sessions, refusals, empty answers, availability.
- `features/novera/noveraHistory.test.ts`: per account, sign-out, validation, the age and size limits.
- `features/novera/RichAnswer.test.tsx`: blocks, bold, no HTML, in-app links only.
- `features/novera/NoveraChatWindow*.test.tsx`, `components/*.test.tsx`: the chat, history at every
  width, StrictMode.
- `features/novera/pages/NoveraPage.test.tsx`: router state only, asked once, close.
- `components/ask-novera/AskNoveraPalette.test.tsx`: the search entry points, with the flag on and off.
