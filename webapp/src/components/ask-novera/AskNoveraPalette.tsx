// Copyright (c) 2026 WSO2 LLC. (https://www.wso2.com).
//
// WSO2 LLC. licenses this file to you under the Apache License,
// Version 2.0 (the "License"); you may not use this file except
// in compliance with the License.
// You may obtain a copy of the License at
//
// http://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing,
// software distributed under the License is distributed on an
// "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY
// KIND, either express or implied.  See the License for the
// specific language governing permissions and limitations
// under the License.

import {
  alpha,
  Box,
  Button,
  Chip,
  Dialog,
  Header,
  IconButton,
  InputBase,
  Tooltip,
  Typography,
} from "@wso2/oxygen-ui";
import {
  ExternalLinkIcon,
  SearchIcon,
  SparklesIcon,
  XIcon,
} from "@wso2/oxygen-ui-icons-react";
import BrandLockup from "@components/top-bar/BrandLockup";
import AppIconBadge from "./AppIconBadge";
import { visuallyHidden } from "@utils/visuallyHidden";
import { useEffect, useRef, useState, type FormEvent, type JSX } from "react";
import { useNavigate } from "react-router";
import type { Capability } from "@constants/appMenu";
import { PIN_KIND_META } from "@features/pinned/pinKinds";
import { usePinnedEntries } from "@features/pinned/usePinned";
import ResultList from "./ResultList";
import { useSearchResults } from "./useSearchResults";

const CANVAS_COLUMN_MAX_WIDTH = 680;

/**
 * Props for the AskNoveraPalette overlay component.
 */
export interface AskNoveraPaletteProps {
  /** Anchor element for focus restoration when closing */
  anchorEl?: HTMLElement | null;
  /** Close callback when user clicks back/close or presses Escape */
  onClose: () => void;
  /** Initial search query passed from TopBar */
  initialQuery?: string;
  /** Optional user capabilities for role-based catalog filtering */
  userCaps?: Set<Capability>;
  /** Hands the text to Novera when no application and no content matched. */
  onAskNovera?: (question: string) => void;
  /** Opens Novera's chat with nothing asked yet (the Ask Novera button, empty search). */
  onOpenNovera?: () => void;
  /**
   * Reports every change to the text, including clearing it, so the top bar's
   * search field shows the same text and can close the panel when it is emptied.
   */
  onQueryChange?: (query: string) => void;
}

/**
 * Full-screen search overlay palette for app discovery and direct route navigation.
 *
 * Implements the full-screen canvas takeover layout:
 * 1. Sticky top navigation bar: symmetrically centered search bar, brand back button, and ESC exit.
 * 2. Centered content column: Best match action card with deep keyword search; pressing Enter opens the match.
 * 3. Pinned page shortcuts when query is empty. Changes to initialQuery replace the canvas query.
 */
export default function AskNoveraPalette({
  anchorEl,
  onClose,
  initialQuery = "",
  userCaps,
  onAskNovera,
  onOpenNovera,
  onQueryChange,
}: AskNoveraPaletteProps): JSX.Element {
  const navigate = useNavigate();
  const pinned = usePinnedEntries();
  const canvasInputRef = useRef<HTMLInputElement>(null);
  const scrollStageRef = useRef<HTMLDivElement>(null);

  const [canvasQuery, setCanvasQuery] = useState(initialQuery);
  const [prevInitialQuery, setPrevInitialQuery] = useState(initialQuery);

  if (prevInitialQuery !== initialQuery) {
    setPrevInitialQuery(initialQuery);
    setCanvasQuery(initialQuery);
  }

  // Focus goes into the search field through its `autoFocus` (below), not an
  // effect here. The Dialog renders through a portal, so on this component's
  // first mount the field does not exist yet: an effect found no input, and
  // MUI's focus trap then focused the dialog container. Typing started in the
  // top bar opens this panel on its first letter, so every following key was
  // lost ("I type L and cannot type any more"). `autoFocus` focuses the field
  // the moment it is created, before the focus trap looks, so the trap keeps it.
  //
  // Once, when it first takes focus: the caret goes after the text, so typing
  // carries on where it left off in the top bar.
  const caretPlaced = useRef(false);
  const placeCaretAtEnd = (input: HTMLInputElement): void => {
    if (caretPlaced.current) return;
    caretPlaced.current = true;
    const end = input.value.length;
    input.setSelectionRange(end, end);
  };

  // Restore focus to anchor element on close (or mobile trigger if desktop search was hidden on resize).
  //
  // Deferred to the next task and cancelled if the effect starts again. In
  // development the app runs in StrictMode (main.tsx), which runs this effect's
  // cleanup once right after the panel OPENS (mount → cleanup → mount). Run
  // immediately, that "close" moved focus back to the top bar's field behind the
  // panel; MUI's focus trap then focused the panel container, and no key the
  // user typed after the first letter reached any field. Deferred, StrictMode's
  // re-mount cancels it; a real close (unmount) has no re-mount, so it runs.
  const restoreFocusTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (restoreFocusTimer.current !== null) {
      clearTimeout(restoreFocusTimer.current);
      restoreFocusTimer.current = null;
    }
    return () => {
      restoreFocusTimer.current = setTimeout(() => {
        restoreFocusTimer.current = null;
        const input = anchorEl?.querySelector<HTMLElement>("input");
        if (input && input.getClientRects().length > 0) {
          input.focus();
        } else if (anchorEl && anchorEl.getClientRects().length > 0) {
          anchorEl.focus();
        } else {
          document.querySelector<HTMLElement>('button[aria-label="Ask Novera"]')?.focus();
        }
      }, 0);
    };
  }, [anchorEl]);

  const handleClear = (): void => {
    setCanvasQuery("");
    onQueryChange?.("");
    canvasInputRef.current?.focus();
  };

  const handleOpenApp = (href: string, isExternal?: boolean): void => {
    if (isExternal || href.startsWith("http://") || href.startsWith("https://")) {
      window.open(href, "_blank", "noopener,noreferrer");
    } else {
      navigate(href);
    }
    onClose();
  };

  // The search: Best Match app, its related results, and whether Enter asks Novera.
  const results = useSearchResults(canvasQuery, userCaps);
  const { primaryApp, subApps, nothingMatched } = results;

  // Panel 3, Ask Novera "<text>": the last panel of every search, under the
  // results, so Novera is always one click away.
  const showNoveraPanel = Boolean(onAskNovera) && Boolean(canvasQuery.trim());

  const askNovera = (): void => {
    const question = canvasQuery.trim();
    if (!question || !onAskNovera) return;
    onAskNovera(question);
    onClose();
  };

  // Ask Novera button in the search field: straight to Novera, asking the text if there is any.
  const showNoveraButton = Boolean(onAskNovera || onOpenNovera);
  const openNoveraDirectly = (): void => {
    const question = canvasQuery.trim();
    if (question && onAskNovera) {
      onAskNovera(question);
    } else if (onOpenNovera) {
      onOpenNovera();
    } else {
      return;
    }
    onClose();
  };

  const handleCanvasSearchSubmit = (e: FormEvent<HTMLFormElement>): void => {
    e.preventDefault();
    // Enter always searches, as in the top bar: it opens the Best Match app,
    // or with no match the results page. Novera is asked only when chosen
    // (panel 3 or the Ask Novera button), never by Enter.
    const q = canvasQuery.trim();
    if (primaryApp) {
      handleOpenApp(primaryApp.href, primaryApp.isExternal);
    } else if (q) {
      navigate(`/search?q=${encodeURIComponent(q)}`);
      onClose();
    }
  };

  return (
    <Dialog
      fullScreen
      open
      onClose={onClose}
      // This panel returns focus itself on close (the deferred effect above).
      // MUI's own restore must be off: in StrictMode (development) its focus trap
      // runs its "restore" cleanup right after the panel OPENS, focusing the top
      // bar's field behind it; the trap then focuses the dialog container, and
      // typing after the first letter reaches no field.
      disableRestoreFocus
      aria-labelledby="ask-novera-palette-title"
      transitionDuration={0}
      // Full-screen canvas takeover: strip Oxygen's floating dialog paper styling (acrylic blur and
      // elevation gradient) so the canvas acts as an opaque, high-performance solid page view.
      slotProps={{
        paper: {
          sx: {
            bgcolor: "background.default",
            backgroundColor: "var(--oxygen-palette-background-default)",
            backdropFilter: "none",
            backgroundImage: "none",
            color: "text.primary",
            display: "flex",
            flexDirection: "column",
            overflow: "hidden",
          },
        },
      }}
    >
      {/* Visually hidden heading giving the search dialog an accessible name */}
      <Typography id="ask-novera-palette-title" sx={visuallyHidden}>
        Ask Novera app search
      </Typography>

      {/* Sticky Top Bar: Symmetric flanks with perfectly centered search bar */}
      <Box
        sx={{
          minHeight: 64,
          borderBottom: 1,
          borderColor: "divider",
          bgcolor: "background.default",
          backgroundColor: "var(--oxygen-palette-background-default)",
          backdropFilter: "none",
          backgroundImage: "none",
          px: { xs: 2, sm: 3 },
          display: "flex",
          alignItems: "center",
          gap: { xs: 1.5, sm: 2 },
          flexShrink: 0,
          boxShadow: (t) =>
            `0 1px 3px ${alpha(t.palette.common.black, t.palette.mode === "dark" ? 0.4 : 0.05)}`,
        }}
      >
        {/* Left Flank: Brand lockup acts as back button */}
        <Box
          sx={{
            width: { xs: "auto", sm: 140, md: 160 },
            display: "flex",
            alignItems: "center",
            flexShrink: 0,
          }}
        >
          <Header.Brand sx={{ flexShrink: 0, m: 0 }}>
            <Box
              component="button"
              type="button"
              onClick={onClose}
              aria-label="Close search"
              sx={{
                background: "none",
                border: "none",
                p: 0,
                m: 0,
                display: "flex",
                alignItems: "center",
                textDecoration: "none",
                color: "inherit",
                cursor: "pointer",
                borderRadius: 1,
                flexShrink: 0,
                "&:hover": { opacity: 0.85 },
                "&:focus-visible": {
                  outline: 2,
                  outlineStyle: "solid",
                  outlineColor: "primary.main",
                  outlineOffset: 2,
                },
              }}
            >
              <BrandLockup />
            </Box>
          </Header.Brand>
        </Box>

        {/* Center Column: Symmetrically centered search bar */}
        <Box
          sx={{
            flex: 1,
            display: "flex",
            justifyContent: "center",
            minWidth: 0,
          }}
        >
          {/* Hand-built search field using InputBase to match TopBar's compact pill styling,
              focus ring, and dynamic clear button, which Oxygen's rigid 40px SearchBar cannot accommodate. */}
          <Box
            component="form"
            onSubmit={handleCanvasSearchSubmit}
            sx={{
              width: "100%",
              maxWidth: CANVAS_COLUMN_MAX_WIDTH,
              display: "flex",
              alignItems: "center",
              gap: 1.25,
              bgcolor: "action.hover",
              border: 1,
              borderColor: "primary.main",
              // 20px, the same corner as the top bar's search field.
              borderRadius: "20px",
              px: 1.75,
              py: 0.5,
              boxShadow: (t) =>
                `0 0 0 1px ${
                  t.vars
                    ? `rgba(${t.vars.palette.primary.mainChannel} / ${
                        t.palette.mode === "dark" ? 0.45 : 0.25
                      })`
                    : alpha(t.palette.primary.main, t.palette.mode === "dark" ? 0.45 : 0.25)
                }`,
            }}
          >
            {/* Ask Novera: an icon button first in the search field, matching the top bar;
                opens Novera with the typed text (if any). */}
            {showNoveraButton ? (
              <Tooltip
                describeChild
                arrow
                placement="bottom-start"
                title={
                  <Box sx={{ py: 0.25 }}>
                    <Box component="span" sx={{ display: "block", fontWeight: 700 }}>
                      Ask Novera
                    </Box>
                    <Box component="span" sx={{ display: "block", opacity: 0.85 }}>
                      Chat with Novera, Choreo Labs&rsquo; assistant
                    </Box>
                  </Box>
                }
              >
                <IconButton
                  type="button"
                  onClick={openNoveraDirectly}
                  aria-label="Ask Novera"
                  sx={{
                    flexShrink: 0,
                    width: 30,
                    height: 30,
                    borderRadius: "14px",
                    bgcolor: "primary.main",
                    color: "primary.contrastText",
                    "&:hover": { bgcolor: "primary.dark" },
                  }}
                >
                  <SparklesIcon size={18} />
                </IconButton>
              </Tooltip>
            ) : null}
            <SearchIcon size={16} style={{ flexShrink: 0 }} />
            <InputBase
              inputRef={canvasInputRef}
              autoFocus
              onFocus={(e) => placeCaretAtEnd(e.target as HTMLInputElement)}
              value={canvasQuery}
              onChange={(e) => {
                setCanvasQuery(e.target.value);
                onQueryChange?.(e.target.value);
              }}
              // Without Novera (its flag off), the search reads as before.
              placeholder={onAskNovera ? "Search apps, or ask Novera a question…" : "Search apps by name, description, or keyword..."}
              inputProps={{ "aria-label": "Search query" }}
              sx={{
                flex: 1,
                fontSize: 13.5,
                color: "text.primary",
                "& input": { p: 0 },
              }}
            />
            {canvasQuery ? (
              <IconButton
                size="small"
                onClick={handleClear}
                aria-label="Clear query"
                sx={{ p: 0.25, color: "text.secondary" }}
              >
                <XIcon size={14} />
              </IconButton>
            ) : null}
          </Box>
        </Box>

        {/* Right Flank: ESC exit shortcut indicator */}
        <Box
          sx={{
            width: { xs: "auto", sm: 140, md: 160 },
            display: "flex",
            alignItems: "center",
            justifyContent: "flex-end",
            flexShrink: 0,
          }}
        >
          <Box
            component="button"
            type="button"
            onClick={onClose}
            aria-label="Close search (Esc)"
            sx={{
              cursor: "pointer",
              bgcolor: "action.hover",
              border: 1,
              borderColor: "divider",
              borderRadius: 0.75,
              px: 1.25,
              py: 0.5,
              display: { xs: "none", sm: "flex" },
              alignItems: "center",
              justifyContent: "center",
              "&:hover": { borderColor: "text.disabled" },
              "&:focus-visible": { outline: 2, outlineStyle: "solid", outlineColor: "primary.main" },
            }}
          >
            <Typography variant="caption" sx={{ fontSize: 11, fontWeight: 600, color: "text.secondary" }}>
              ESC
            </Typography>
          </Box>
        </Box>
      </Box>

      {/* Scrollable Stage: centered content column */}
      <Box
        ref={scrollStageRef}
        sx={{
          flex: 1,
          overflowY: "auto",
          scrollBehavior: "smooth",
          px: { xs: 2, sm: 3, md: 4 },
          py: 2.5,
        }}
      >
        <Box
          sx={{
            maxWidth: CANVAS_COLUMN_MAX_WIDTH,
            width: "100%",
            mx: "auto",
            display: "flex",
            flexDirection: "column",
            gap: 2.5,
          }}
        >
          {/* Panel 1: Best Match. The whole card opens the app (no separate button);
              a Switch-app app shows its own icon and colour, as Switch app does. */}
          {primaryApp && (
            <Box sx={{ display: "flex", flexDirection: "column", gap: 1 }}>
              <Typography
                variant="overline"
                sx={{ color: "text.secondary", fontWeight: 600, letterSpacing: 0.5 }}
              >
                Best Match
              </Typography>
              <Box
                component="button"
                type="button"
                aria-label={primaryApp.label}
                onClick={() => {
                  handleOpenApp(primaryApp.href, primaryApp.isExternal);
                }}
                sx={{
                  display: "flex",
                  alignItems: "center",
                  gap: 1.75,
                  width: "100%",
                  p: 2,
                  m: 0,
                  font: "inherit",
                  textAlign: "left",
                  color: "inherit",
                  cursor: "pointer",
                  borderRadius: 1,
                  border: 1,
                  borderColor: "divider",
                  bgcolor: "background.paper",
                  transition: "background-color .15s, border-color .15s",
                  "&:hover": {
                    bgcolor: "action.hover",
                    borderColor: "primary.main",
                  },
                  "&:focus-visible": {
                    outline: "2px solid",
                    outlineColor: "primary.main",
                    outlineOffset: 2,
                  },
                }}
              >
                {primaryApp.appKey ? (
                  <AppIconBadge appKey={primaryApp.appKey} icon={primaryApp.icon} size={44} />
                ) : (
                  <Box
                    aria-hidden
                    sx={{
                      display: "grid",
                      placeItems: "center",
                      width: 44,
                      height: 44,
                      borderRadius: "30%",
                      flexShrink: 0,
                      bgcolor: "action.hover",
                      color: "text.primary",
                    }}
                  >
                    <primaryApp.icon size={22} />
                  </Box>
                )}
                <Box sx={{ minWidth: 0, flex: 1 }}>
                  <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap" }}>
                    <Typography sx={{ fontSize: 15, fontWeight: 600, lineHeight: 1.3, color: "text.primary" }}>
                      {primaryApp.title}
                    </Typography>
                    {/* Says what the result is: an app from Switch app (Legal, People Ops…),
                        not a screen or a document inside one. */}
                    {primaryApp.appKey ? (
                      <Chip
                        label="App"
                        size="small"
                        sx={{
                          height: 20,
                          fontSize: 11,
                          fontWeight: 600,
                          borderRadius: 0.5,
                          // Highlighted: the brand colour on a light wash of it.
                          bgcolor: (t) =>
                            t.vars
                              ? `rgba(${t.vars.palette.primary.mainChannel} / ${
                                  t.palette.mode === "dark" ? 0.2 : 0.12
                                })`
                              : alpha(t.palette.primary.main, t.palette.mode === "dark" ? 0.2 : 0.12),
                          color: "primary.main",
                        }}
                      />
                    ) : null}
                  </Box>
                  {primaryApp.hint ? (
                    <Typography
                      variant="body2"
                      sx={{ fontSize: 12.5, color: "text.secondary", lineHeight: 1.35, mt: 0.25 }}
                    >
                      {primaryApp.hint}
                    </Typography>
                  ) : null}
                </Box>
                {primaryApp.isExternal ? (
                  <ExternalLinkIcon size={16} style={{ flexShrink: 0, opacity: 0.6 }} />
                ) : null}
              </Box>
            </Box>
          )}

          {/* Panel 2: "Related results": the Best Match app's screens, the matching ones first */}
          {primaryApp && subApps.length > 0 && (
            <ResultList
              heading="Related results"
              label="Related apps"
              items={subApps}
              showCategory={false}
              onOpen={(entry) => {
                handleOpenApp(entry.href, entry.isExternal);
              }}
            />
          )}

          {/* Pinned Pages (when search query is empty) */}
          {!canvasQuery.trim() && pinned.length > 0 && (
            <Box sx={{ display: "flex", flexDirection: "column", gap: 1.25 }}>
              <Typography
                variant="overline"
                sx={{ color: "text.secondary", fontWeight: 600, letterSpacing: 0.5 }}
              >
                Pinned Pages
              </Typography>
              <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1 }}>
                {pinned.map((entry) => {
                  const Icon = PIN_KIND_META[entry.kind].icon;
                  return (
                    <Button
                      key={`${entry.kind}-${entry.id}`}
                      variant="outlined"
                      size="small"
                      startIcon={<Icon size={14} />}
                      onClick={() => {
                        handleOpenApp(entry.href, false);
                      }}
                      sx={{
                        borderRadius: 1,
                        textTransform: "none",
                        fontSize: 12.5,
                        color: "text.primary",
                        borderColor: "divider",
                        "&:hover": { borderColor: "primary.main" },
                      }}
                    >
                      {entry.label}
                    </Button>
                  );
                })}
              </Box>
            </Box>
          )}

          {/* Empty Search State */}
          <Box role="status" aria-live="polite">
            {nothingMatched ? (
              <Box sx={{ pt: 4, pb: 1, textAlign: "center", color: "text.secondary" }}>
                <Typography variant="body1" sx={{ fontWeight: 500 }}>
                  No apps found matching &ldquo;{canvasQuery}&rdquo;
                </Typography>
              </Box>
            ) : null}
          </Box>

          {/* Panel 3: Ask Novera "<text>", last, for every search */}
          {showNoveraPanel ? (
            <Box sx={{ display: "flex", flexDirection: "column", gap: 1 }}>
              <Typography
                variant="overline"
                sx={{ color: "text.secondary", fontWeight: 600, letterSpacing: 0.5 }}
              >
                Novera
              </Typography>
              <Button
                variant="outlined"
                onClick={askNovera}
                startIcon={<SparklesIcon size={16} />}
                sx={{
                  justifyContent: "flex-start",
                  borderRadius: 1,
                  textTransform: "none",
                  fontWeight: 600,
                  fontSize: 13.5,
                  px: 2,
                  py: 1.25,
                }}
              >
                Ask Novera &ldquo;{canvasQuery.trim()}&rdquo;
              </Button>
            </Box>
          ) : null}
        </Box>
      </Box>
    </Dialog>
  );
}
