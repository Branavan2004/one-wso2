# Novera chat — functional specification

**Status:** released. Novera is no longer behind a preview flag: it is on wherever
`ONE_WSO2_NOVERA_URL` is set. The token review is described in [Auth](#5-auth).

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

Novera is Choreo Labs' assistant. In One WSO2 it answers questions about WSO2's legal policies and processes
(NDAs, governing law, gifts and hospitality…) and points people to the right One WSO2 app for things
like leave and loans. It is its own app: the webapp sends questions to the agent orchestrator and shows
its answers; it knows nothing about the domains behind it.

## 2. The page (`/novera`)

- **An app like any other** (Legal, People Ops…): it is in the app switcher, and keeps One WSO2's top
  bar and side rail. The **conversation** fills the content
  area edge to edge (no padding; the area itself does not scroll, the messages do), with the
  **composer** at the bottom. You leave it like any other app, from the rail or the app switcher:
  there is no close button, and Esc does not leave it.
- **The side rail is the history:** **New chat**, then the saved chats grouped by day (Today,
  Yesterday, Previous 7 days, Older), newest first; the groups start open and move on at midnight
  while the page stays open. Choosing a chat opens `/novera?chat=<id>` and replaces the history entry
  (Back leaves Novera), and the open chat's row is selected. The rail's New chat starts a new chat
  exactly like the header's, clearing an unsent draft. The chat's header has New chat and **Delete
  chat** (for the open chat). The rail and the chat share one copy of the chats, so the rail lists a
  new chat even when the browser can't store them. The conversation is part of the page, not a
  dialog, so the top bar and the rail stay usable with a screen reader and the keyboard.
- **An empty chat** shows a greeting and four starter questions.
- **Composer:** Enter sends, Shift+Enter adds a line (on a touch screen, Enter adds a line and Send
  sends); an Enter that accepts an IME conversion never sends. At most 2,000 characters, with a counter
  near the limit; a longer question (e.g. handed over from the search) waits in the composer and can't
  be sent. Nothing is sent while the text is blank or a question is on its way. Says "Novera is not
  available" when `ONE_WSO2_NOVERA_URL` isn't set; the placeholder is "Ask Novera…" on a new chat and
  "Reply to Novera…" after.
- **Answers** render as text: paragraphs (line breaks kept), bullet and numbered lists (numbering
  carries on across a sub-bullet or paragraph; indented bullets nest under their step), headings,
  `**bold**` and ```` ``` ```` code blocks. Long words wrap. HTML is never interpreted. A Markdown link
  becomes a link only when its target is a One WSO2 path (`/me/leave`), which opens in the app, or the
  Google Drive address of the source document the answer cites, in exactly the form the policy search
  returns it (`https://drive.google.com/open?id=<file id>`), which opens in a new tab. Other Google
  addresses (Forms, Docs pages, other Drive pages) are not links. Any other link shows its label
  only: its address is not shown, so an answer cannot send people to another site.
- **Copy** under each answer copies it as plain text (no Markdown symbols); "Copied" is also announced
  to screen readers. Messages from before today show their date as well as the time.
- **Refusals and errors:** an out-of-scope refusal shows as an info notice; a failed request shows the
  error as an error notice, in the chat: "Novera couldn't be reached. Try again in a moment." when it
  wasn't reached or answered 5xx, a sign-in message on 401, the timeout's own text, else the
  orchestrator's message. Never a gateway's body or the browser's "Failed to fetch". Both render links and bold like an answer, and are polite
  (`role="status"`), so reopening a chat does not announce old errors again.
- **Thinking…** shows while an answer is on its way, in a live region that is always on the page, so
  screen readers announce it.
- **Not available:** when `ONE_WSO2_NOVERA_URL` is unset, the page says "Novera isn't available to
  you yet." and the composer is disabled. There is no health check before a question: the platform's
  health probes keep an instance that isn't running out of service, and a question that fails anyway
  shows its error in the chat.

## 3. Ways in from the search

- An **Ask Novera button** inside the top-bar search pill. It asks the text in the search bar, or
  opens Novera to start a chat when nothing (or only spaces) is typed. Below `md`, when pinned apps
  leave the pill only 200px, the button is hidden; the row below still reaches Novera.
- An **"Ask Novera “…”" row** at the bottom of the search suggestions, below "Show all results".
- On phones, the full-screen search adds an **Ask Novera** panel under the results ("Ask Novera “…”",
  for any text) and an **Ask Novera** button in its field, which behaves as the top-bar button.
  Its placeholder reads "Search apps, or ask Novera a question…".

**One rule on every screen size:** Novera is asked only when chosen (the button or the Ask Novera
row/panel). **Enter always searches:** it opens the highlighted row, or the Best Match app, or with no
match the results page; it never asks Novera by itself, so a typo or an unknown name isn't sent to it.

The question's length is checked where every question goes, the chat's `send()`: one over 2,000
characters is not sent, and waits in the composer with its counter.

**The question is handed over in router state only** (`NoveraPageState { q }`), never in the URL. A
question in the URL (`/novera?q=…`) would be sent the moment anyone opened a link to it, with the
reader's token, and stored as their own message. Router state is set only by navigating inside One
WSO2, so an outside link cannot ask Novera anything. A `?q=` in the URL is ignored. The question is
asked once, then removed from the history entry, so a reload or Back does not ask it again.

## 4. Chat history

- Kept in this browser only (`localStorage`), as a convenience, not a record. It can come back empty
  (private window, cleared site data); the chat works the same without it.
- **Per account:** stored under `one.novera.chats.v1.<sub>`. Another account on the same browser never
  sees the first account's chats.
- **Wiped on sign-out** (`SIGNING_OUT_EVENT`), for every account on the browser. Nothing is saved after
  it, so a late answer cannot write the history back. Other open tabs read the history back from
  storage whenever another tab changes it (so they clear when it is removed), and every change is applied
  to the latest saved list rather than a tab's own copy, so one tab never overwrites another's newer chats.
  Storage failures are logged (the operation and error type only, never chat text or the account).
- **Validated when loaded:** each chat and message is checked in full; a malformed record is dropped
  and the rest are kept.
- **Kept short:** at most 50 chats; each keeps its latest 100 messages; and the whole history stays
  under 1,000,000 characters, dropping the oldest chats (localStorage holds about 5 MB for the whole
  site). If the browser still refuses, the oldest chats are dropped until it accepts, or the key is
  removed, so a deleted chat never comes back. Chats untouched for 30 days are dropped from every
  account's history when Novera loads.
- Grouped in the side rail by Today, Yesterday, Previous 7 days and Older, newest first within each
  day (see section 2).
- The open chat can be deleted from its header (**Delete chat**), except while it waits for an
  answer. Deleting opens New chat, moves focus to the composer, and offers **Undo** for a few seconds,
  which brings the chat back and reopens it.

## 5. Auth

- **Calls:** `POST {ONE_WSO2_NOVERA_URL}/chat` with `{ message, session_id?, context: { channel:
  "onewso2_web", timezone } }`, with the token below. That is the only call; a chat request is not
  retried: each attempt is a full model call.
- **Token:** the user's One WSO2 Asgardeo access token, the same one every One WSO2 backend receives.
  Audience: the One WSO2 client ID; scopes `openid email groups profile`.
- **The orchestrator** verifies it (signature via the Asgardeo JWKS; `exp`, `iss`, `aud`), does not
  send it to the model, store it or log it, and decides what Novera may do on the `onewso2_web` channel.
- **Forwarded, not exchanged:** the orchestrator relays the same token to each MCP it calls, over
  HTTPS. Every MCP it calls therefore holds a token that works against any One WSO2 backend that
  accepts this audience, until it expires.
- **This boundary needs a security review** (tracked in the token-review issue). Options: a token exchange to a Novera-only audience (or per-MCP audiences), or MCPs that
  accept an orchestrator credential plus a signed user assertion instead.

## 6. Configuration

| Key | Where | What |
|---|---|---|
| `ONE_WSO2_NOVERA_URL` | `config.js` | The agent orchestrator's base URL. Unset: Novera is "not available". |

Turning Novera on in an environment also needs:

- the orchestrator to allow the One WSO2 origin (CORS) and accept the One WSO2 access token;
- if the host sends a Content-Security-Policy, the orchestrator's origin in its `connect-src`
  (`index.html` sets none).

In development, Vite proxies `/novera-api` to an orchestrator on `localhost:8000`.

## 7. Out of scope

- The orchestrator, its routing, and the MCPs behind it.
- Streaming answers; attachments; sharing chats; renaming chats; history on the server.

## 8. Tests

- `features/novera/api/useNovera.test.tsx`: the request, sessions, refusals, empty answers, availability (configured, with no request).
- `features/novera/noveraHistory.test.ts`: per account, sign-out, validation, the age and size limits.
- `features/novera/RichAnswer.test.tsx`: blocks, bold, no HTML, in-app links and cited Drive documents
  (`open?id=`) only.
- `features/novera/NoveraChatWindow*.test.tsx`, `components/*.test.tsx`: the chat, New chat, Delete
  chat and Undo, the page's open chat, part of the page and not a dialog, StrictMode.
- `features/novera/useNoveraRail.test.ts`, `components/side-rail/SideRail.novera*.test.tsx`: the rail's
  New chat and chats by day (moving on at midnight), the selected chat, opening a chat from the rail
  (replacing the entry), and `/novera` resolving to Novera's rail.
- `features/novera/noveraApp.test.ts`, `layouts/fullPageRoutes.test.ts`: Novera in the registry and
  edge to edge.
- `features/novera/pages/NoveraPage.test.tsx`: router state only, asked once, the rail's New chat
  starts a new chat.
- `components/ask-novera/AskNoveraPalette.test.tsx`: the search entry points.
