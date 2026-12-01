# Top-bar search — functional specification (partial)

**Status:** partial. This covers only the top-bar app search: the suggestions under the search bar and
the search results page. The Novera chat, and asking Novera from the search, are specified separately.

**Issue:** [wso2-digital-team-project-management#2422](https://github.com/wso2-enterprise/wso2-digital-team-project-management/issues/2422),
under the EPIC [#1596 Implement Novera frontend in OneWSO2](https://github.com/wso2-enterprise/wso2-digital-team-project-management/issues/1596).

**Delivered in two PRs:**

1. **Suggestions as you type** (`rankApps()`, the dropdown). Until the second PR, "Show all results"
   and Enter open the existing full-screen search.
2. **Search results page** (`/search?q=`). "Show all results" and Enter open it instead.

---

## 1. Purpose

People look for an app (Legal, Finance, People Ops…) or a screen inside one (NDA, Leave). The search
finds the **app first**, as it appears in Switch app, and then the app's screens, so the answer reads
"this is in Legal, here are Legal's screens" rather than a flat list of pages.

## 2. Ranking

- **One score.** Every candidate is scored by `scoreEntry()` (`directoryCatalog.ts`), unchanged by
  this work: exact title, keyword, title prefix, title contains, category, tag, keyword word, hint.
- **Apps are the Switch-app apps** (`PERSPECTIVES`), in the order the user can see them. An app's score
  is the best score of its own name, its screens, and the catalog entries under it.
- **`rankApps(query, userCaps)`** returns every app that scored above 0, best first (ties keep the
  Switch-app order), each with all of its screens and the screens the text matched, plus `others`:
  catalog entries that belong to no app (Settings & Preferences…).
- **Best Match** (`searchApps()`) is the top app, exactly as before. When a catalog entry outside any
  app scores higher than every app, that entry is the Best Match instead.
- **What a user can see.** When the catalog lists a screen, the catalog decides whether it is offered;
  otherwise the rail item's `requires` decides. Screens open in the app, or in a new tab when they
  live outside One WSO2.

## 3. Suggestions as you type

A dropdown under the search bar, over the page. The page stays where it is, and focus never leaves the
search field.

| Row | What it shows | Opens |
|---|---|---|
| Best Match | The app's Switch-app icon and colour, an "App" tag, and its hint. A Best Match outside any app shows its own icon and no tag. When nothing matched: "No apps found matching “…”" | The app |
| Related results | Up to 5 of the app's screens, the matching ones first | The screen |
| Show all results for “…” | Always last | Every result (see 4) |

**Keyboard and mouse**

- ↓ / ↑ move through the rows; with nothing highlighted, ↓ picks the first row and ↑ the last.
- Enter opens the highlighted row, or, with none, shows every result.
- Esc clears the text and closes the dropdown; focus stays in the field.
- A click outside closes the dropdown; a click back into the field reopens it.
- Any navigation (a result, the logo, Back) closes the dropdown and empties the search bar, except
  on the results page, which keeps the text it lists results for.
- ⌘K / Ctrl+K focuses the search field.

**Accessibility.** The field is a `combobox` named "Search apps", with `aria-expanded`,
`aria-controls` and `aria-activedescendant`. The dropdown is a `listbox` whose rows are `option`s;
its section headings are `li role="presentation"`, not options.

**Phones.** The search field is hidden; the search button opens the full-screen search.

**Layout.** The dropdown is as wide as the search field (at least 440px), and follows it when the
window resizes.

## 4. Search results page (`/search?q=`)

Opened by "Show all results" or by Enter with no row highlighted. The search bar keeps the text while
the page is open.

- **Its own page, not an app's.** The page searches every app, so it shows no app's side rail (and
  the top bar hides its sidebar button there). No app owns `/search`; a rail would show the app the
  user was in last, e.g. Legal's NDA and Due Diligence beside results for Finance and Sales. The top
  bar, the search field and the footer stay.

- **Left: "Search Results".** Top Results; Apps, with the number of apps found; each of those apps with
  the number of its matching features (all of them when only the app's name matched); More results,
  for entries outside any app.
- **Top Results.** The Apps first (5, then "View all"); a row opens the app. Then **Features**: the
  matching features from every app in one list, best match first (5, then "View more"); each row
  shows its app's icon and name on the right, and opens its screen. An app found by its name alone
  adds all of its features after the matched ones. Then More results.
- **An app's own view** (chosen on the left) lists all of its features; its header reads
  "8 features · 1 match".
- **Views** are in the URL as `?view=`: `apps`, `other`, or an app's key. An unknown view, or one with
  nothing in it, shows Top Results.
- **Empty states.** No text: "Type in the search bar to find apps." Nothing matched: "No results
  found for “…”".

## 5. Out of scope

- Searching inside an app's content (documents, records). The search finds apps and screens only.
- Changes to `scoreEntry()` or to the catalog's keywords.
- Asking Novera from the search (the Novera chat work).

## 6. Tests

- `components/ask-novera/AskNoveraPalette.test.tsx`: the dropdown, keyboard, mouse, StrictMode
  typing, accessibility, width.
- `features/search/pages/SearchResultsPage*.test.tsx`: the sidebar, views, counts, empty states and
  opening results.
