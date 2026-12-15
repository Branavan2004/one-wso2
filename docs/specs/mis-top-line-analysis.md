# Finance MIS: Top Line Analysis

Issue: wso2-open-operations/one-wso2#720 · Status: In progress · Last updated: 2026-12-08

## Problem

Finance users still open the standalone Finance MIS app for Top Line Analysis, which means a second
sign-in, a second shell and a second app to keep running. Porting it into the Finance perspective
retires that dependency so the standalone can be decommissioned.

## Users and stories

- As a finance analyst with the Top Line privilege, I want Top Line Analysis inside One, so that I
  no longer need the standalone app.
  - Given I hold privilege 654, when I open Finance, MIS, Top Line Analysis, then I see the tabs
    below. Without 654 I see the locked state, not the tabs.
- As a finance analyst, I want to cut every tab by region, sub region, customer size and sale type
  where the standalone offers it, so that I can compare segments.
  - Given a filter is applied, when I change tab or reload, then the filter and the view survive in
    the address.
- As a finance analyst, I want to export a tab's table, so that I can take it into a spreadsheet or
  a document.
  - Given I am on Buckets, Deal Size, Industry, Geo or Discounts, when I choose CSV, Excel or PDF,
    then I get that table. Summary and Treemaps have no export, as in the standalone.
- As a Finance reviewer, I want Discounts Provided shown only to those cleared for it.
  - Given the service has `discountsProvidedEnabled` on and I hold 456 on top of 654, then the tab
    appears last. Otherwise it is absent and its address redirects to the landing tab.

## Behaviour

Seven tabs in this order, each at its own address under the Top Line path so Back and bookmarks work:
Summary (the landing tab), ARR Customer Buckets, Deal Size VS Customer Size, ARR By Industry,
Customer Geo Spread, Treemaps, and Discounts Provided (last, gated).

- **Summary:** one card per other tab for its newest period (the last closed quarter, or the closed
  financial year in the first quarter). A card whose figures fail shows a dash and "Data unavailable".
- **ARR Customer Buckets:** Annual and Quarterly views (`?view=`), Value and Percent modes, a
  category (Exit, New, Acquired, Expansion, Reduction, Lost), YoY and ACV, Net ARR Movement.
  Filters: Region, Sub Region, Customer Size, Sale Type.
- **Deal Size VS Customer Size:** deal size bands by employee-count bucket, per period.
- **ARR By Industry:** ARR and share by NAICS industry.
- **Customer Geo Spread:** countries by sales model (direct, partner, mixed) as tables, and a bubble
  map with region zoom. The map, its geometry and its dependencies load only with this tab.
- **Treemaps:** ARR and customer count by region for the last closed quarter and three closed years.
- **Discounts Provided:** bookings, discount and bookings after discount by placement year and
  Software, Cloud or PSO section, with filters.
- **API:** both reused, none new or changed.
  - `POST /accounts` on the MIS ARR backend: one book of accounts as at one date and cut, used by
    every tab except Discounts. The body is the cache key, so tabs sharing a book make one request.
  - `POST /opportunities/discount-summary` on the same backend: Discounts Provided only.
  - `GET /user-info` and `GET /app-configs`: privileges and the Discounts flag (existing).
- **UI:** Finance MIS screens in One's tokens and Oxygen UI. Layout mirrors the standalone; the
  look takes One's visual language (see ADR 0003).
- **Data:** none stored. No tables or migrations.
- **Integrations:** the MIS ARR backend only; the web app calls no system of record directly.

## Non-functional notes

- **Access:** 654 for Top Line (held independently of 987, the ARR Dashboard and Portfolio
  privilege); 456 plus the service flag for Discounts. The server is the authority: the client only
  renders what `user-info` and `app-configs` return.
- **Caching:** results are kept five minutes, keyed by user plus request body, so one signed-in
  user's book is never served to another.
- **Failure:** a failed book blanks only its own column or card, with Retry; the rest still renders.
- **Accessibility:** loading bars are labelled, tables have focus-visible scroll regions, bubble
  animation is off under reduced motion.
- **Audit and PII:** no logging added; account names shown are the service's own data.

## Decisions

| Decision | Why | Alternatives rejected |
|---|---|---|
| Keep the standalone's anatomy, take One's visual language | Finance moves between both apps during the overlap | Rebuilding as One's plain table style (finance rejected it for the earlier ports) |
| Draw the map with d3-geo, topojson-client and world-atlas 110m | The standalone's own projection and data; One's chart library draws no maps | A chart-library map |
| One snapshot read per day and cut, cached by body | Tabs share books; a failed day blanks only itself | One request per tab |
| Discounts off unless flag and 456 | Not cleared for general use | Showing it to everyone with 654 |

## Out of scope

Flash Dashboard, Income Statement, Payables, any backend change, and ARR Analysis (Portfolio), which
is a separate Feature.

## Open questions

| Question | Owner | Needed by |
|---|---|---|
| Finance sign-off on parity with the standalone (screenshots, light and dark) | Finance reviewer | Before the standalone is decommissioned |
| Production spot-check of figures against Salesforce for one period per tab | Finance reviewer | Same |
