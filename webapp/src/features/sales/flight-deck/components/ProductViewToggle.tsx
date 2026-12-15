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

import { Link } from "react-router";
import { Box } from "@wso2/oxygen-ui";

type View = "journey" | "content";

/** The switch in a product's hero: its Sales journey, or everything else on the product (sub pages, contents). The hero is always dark, so the colours are fixed. */
export default function ProductViewToggle({ active, journeyTo, contentTo }: { active: View; journeyTo: string; contentTo: string }) {
  const items: readonly [View, string, string][] = [["journey", "Sales journey", journeyTo], ["content", "All content", contentTo]];
  return (
    <Box component="nav" aria-label="What to show for this product" sx={{ alignSelf: "flex-start", display: "inline-flex", gap: "4px", p: "4px", borderRadius: "999px", bgcolor: "rgba(5,10,28,0.55)", border: "1px solid rgba(255,255,255,0.28)", backdropFilter: "blur(6px)" }}>
      {items.map(([view, label, to]) => (
        <Box
          key={view}
          component={Link}
          to={to}
          aria-current={active === view ? "page" : undefined}
          sx={{ px: "20px", py: "10px", borderRadius: "999px", fontWeight: 600, fontSize: 15, textDecoration: "none", color: active === view ? "#0D1A33" : "#fff", bgcolor: active === view ? "#fff" : "transparent", transition: "background-color 150ms ease", "&:hover": { bgcolor: active === view ? "#fff" : "rgba(255,255,255,0.12)" }, "&:focus-visible": { outline: "2px solid #fff", outlineOffset: 2 } }}
        >
          {label}
        </Box>
      ))}
    </Box>
  );
}
