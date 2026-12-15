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

import { useState } from "react";
import { Autocomplete, Box, Button, Chip, TextField } from "@wso2/oxygen-ui";
import { SearchIcon, TagIcon } from "@wso2/oxygen-ui-icons-react";
import { useTags, type LibraryQuery } from "../api/useLibrary";
import type { FlightDeckTag } from "../api/flightDeckTypes";
import { SORA } from "../flight/primitives";

export const LIBRARY_SEARCH_MAX_LENGTH = 200;

export function queryFrom(selected: readonly FlightDeckTag[], text: string, tags: readonly FlightDeckTag[]): LibraryQuery | null {
  const typed = text.trim().slice(0, LIBRARY_SEARCH_MAX_LENGTH);
  const picked = selected.map((t) => t.tagName);
  const matched = tags.find((t) => t.tagName.toLowerCase() === typed.toLowerCase());
  const all = matched && !picked.includes(matched.tagName) ? [...picked, matched.tagName] : picked;
  if (all.length === 0 && typed === "") return null;
  return { tags: all, text: all.length > 0 ? "" : typed };
}

const asSelected = (query: LibraryQuery | null | undefined): FlightDeckTag[] => (query?.tags ?? []).map((tagName) => ({ tagName, color: "" }));
const identityOf = (query: LibraryQuery | null | undefined): string => (query ? JSON.stringify([query.tags, query.text]) : "");

/** `initial` is the search the results on screen are for: the box follows it when it changes (Back to an earlier search, a cleared search). */
export default function LibrarySearch({ onSearch, initial }: { onSearch: (query: LibraryQuery) => void; initial?: LibraryQuery | null }) {
  const tags = useTags();
  const options = tags.data ?? [];
  const [selected, setSelected] = useState<FlightDeckTag[]>(() => asSelected(initial));
  const [text, setText] = useState(() => initial?.text ?? "");
  const [followed, setFollowed] = useState(() => identityOf(initial));
  if (identityOf(initial) !== followed) {
    setFollowed(identityOf(initial));
    setSelected(asSelected(initial));
    setText(initial?.text ?? "");
  }
  const query = queryFrom(selected, text, options);

  const search = () => {
    if (query) onSearch(query);
  };

  return (
    <Box
      component="form"
      role="search"
      onSubmit={(e) => {
        e.preventDefault();
        search();
      }}
      sx={{ width: "100%", maxWidth: 560, display: "flex", alignItems: "center", gap: 1.5, p: "7px 7px 7px 22px", boxSizing: "border-box", borderRadius: "999px", bgcolor: "var(--fd-panel)", boxShadow: "0 20px 50px rgba(0,0,0,0.35)", "&:focus-within": { boxShadow: "0 0 0 3px var(--fd-hero-accent), 0 20px 50px rgba(0,0,0,0.35)" } }}
>
      <Box sx={{ color: "var(--fd-blue)", display: "flex", flex: "none" }}><SearchIcon size={20} strokeWidth={1.8} /></Box>
      <Autocomplete<FlightDeckTag, true, false, true>
        multiple
        freeSolo
        fullWidth
        options={options}
        value={selected}
        inputValue={text}
        onInputChange={(_, value, reason) => {
          // Picking a tag clears the box; the tag shows as a chip instead.
          if (reason !== "reset") setText(value.slice(0, LIBRARY_SEARCH_MAX_LENGTH));
        }}
        onChange={(_, value) => setSelected(value.filter((v): v is FlightDeckTag => typeof v !== "string"))}
        getOptionLabel={(o) => (typeof o === "string" ? o : o.tagName)}
        isOptionEqualToValue={(o, v) => o.tagName === v.tagName}
        filterSelectedOptions
        renderTags={(value, getTagProps) =>
          value.map((option, index) => {
            const { key, ...rest } = getTagProps({ index });
            return <Chip key={key} {...rest} size="small" icon={<TagIcon size={13} />} label={typeof option === "string" ? option : option.tagName} variant="outlined" sx={{ color: "var(--fd-ink)", borderColor: "var(--fd-line-strong)", "& .MuiChip-deleteIcon": { color: "var(--fd-ink)" } }} />;
          })
        }
        renderInput={(params) => (
          <TextField
            {...params}
            variant="standard"
            placeholder="Search decks, videos, comparisons…"
            slotProps={{ htmlInput: { ...params.inputProps, "aria-label": "Search the Content Library", maxLength: LIBRARY_SEARCH_MAX_LENGTH } }}
            sx={{ "& .MuiInput-underline:before, & .MuiInput-underline:after, & .MuiInput-underline:hover:not(.Mui-disabled):before": { display: "none" }, "& input": { color: "var(--fd-ink)", fontSize: 16, py: 0.75, fontFamily: SORA }, "& input::placeholder": { color: "var(--fd-muted)", opacity: 1 } }}
          />
        )}
        onKeyDown={(e) => {
          // Enter searches whatever is typed; picking an option from the list is done with the arrows and Enter.
          if (e.key === "Enter" && !(e.target as HTMLElement).getAttribute("aria-activedescendant")) {
            e.preventDefault();
            e.stopPropagation();
            search();
          }
        }}
      />
      <Button type="submit" variant="contained" disabled={!query} sx={{ "&&&": { flex: "none", minHeight: 50, px: 3, borderRadius: "999px", fontFamily: SORA, fontSize: 15, fontWeight: 600, textTransform: "none", letterSpacing: "normal", whiteSpace: "nowrap", boxShadow: "none", background: "var(--fd-accent)", color: "var(--fd-accent-ink)", "&:hover": { background: "var(--fd-accent-hover)" }, "&.Mui-disabled": { background: "var(--fd-accent)", color: "var(--fd-accent-ink)", opacity: 1 } } }}>
        Search
      </Button>
    </Box>
  );
}
