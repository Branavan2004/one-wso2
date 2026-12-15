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


import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { authedGet, HttpError } from "@api/http";
import { httpRetry } from "@api/errors";
import { flightDeckServiceUrls } from "@config/apiConfig";
import { openTargetOf, usableContents } from "../util/contentLook";
import { findRouteOrNamed, PRODUCTS_PATH, salesAssetRoutes, visibleChildren } from "../util/routeTree";
import { ROOT, listOf } from "./flightDeckClient";
import { useFlightDeckBasis } from "./useFlightDeckHome";
import type { FlightDeckContent, FlightDeckPageDetails, FlightDeckRoute, FlightDeckSection } from "./flightDeckTypes";

/** The page tree without entries that aren't pages, at every level, so nothing after it has to check. */
function cleanTree(nodes: unknown): FlightDeckRoute[] {
  if (!Array.isArray(nodes)) return [];
  return nodes.filter((r) => r && typeof r === "object").map((r: FlightDeckRoute) => ({ ...r, children: cleanTree(r.children) }));
}

export function useRoutes() {
  const { getAccessToken, userSub, ready } = useFlightDeckBasis();
  return useQuery<FlightDeckRoute[]>({
    queryKey: [ROOT, userSub, "routes"],
    enabled: ready,
    queryFn: async () => {
      const token = await getAccessToken();
      const tree = await authedGet<FlightDeckRoute[]>(flightDeckServiceUrls.routes(), token);
      return cleanTree(tree);
    },
    staleTime: 5 * 60 * 1000,
    retry: httpRetry,
  });
}

export type ProductEntry = { kind: "page"; key: string; label: string; path: string; picture: string | null } | { kind: "link"; key: string; label: string; content: FlightDeckContent; picture: string | null };

/** The products: the pages under the Products page, then its attached links. `undefined` until both are known. */
export function useProducts() {
  const routes = useRoutes();
  const route = routes.data ? findRouteOrNamed(routes.data, PRODUCTS_PATH, "Products") : undefined;
  const details = usePageDetails(routes.data ? (route?.path ?? PRODUCTS_PATH) : null);
  if (routes.isError) return { products: undefined, isError: true, refetch: routes.refetch };
  if (!routes.data || (details.isPending && !details.isError)) return { products: undefined, isError: false, refetch: routes.refetch };
  const pages: ProductEntry[] = visibleChildren(route).map((r) => ({ kind: "page", key: `page-${r.routeId}`, label: r.menuItem, path: r.path, picture: r.thumbnail ?? null }));
  const links: ProductEntry[] = (details.data?.routeContents ?? [])
    .filter((c) => c && typeof c.contentId === "number" && typeof c.description === "string" && openTargetOf(c) !== null)
    .map((c) => ({ kind: "link", key: `link-${c.contentId}`, label: c.description, content: c, picture: c.thumbnail ?? null }));
  return { products: [...pages, ...links], isError: false, refetch: routes.refetch };
}

/** The sales assets: the main parts of the navigation bar, apart from Products. `undefined` until the navigation is known. */
export function useSalesAssets() {
  const routes = useRoutes();
  return { assets: routes.data ? salesAssetRoutes(routes.data) : undefined, isError: routes.isError, refetch: routes.refetch };
}

/** One page's details and the links attached to it. `null` when Flight Deck has no such page (or it is not for this person). */
export function usePageDetails(routePath: string | null) {
  const { getAccessToken, userSub, ready } = useFlightDeckBasis();
  return useQuery<FlightDeckPageDetails | null>({
    queryKey: [ROOT, userSub, "page", routePath],
    enabled: ready && routePath !== null,
    queryFn: async () => {
      const token = await getAccessToken();
      try {
        return (await authedGet<FlightDeckPageDetails>(flightDeckServiceUrls.page(routePath as string), token)) ?? null;
      } catch (error) {
        if (error instanceof HttpError && error.status === 404) return null;
        throw error;
      }
    },
    staleTime: 60 * 1000,
    retry: httpRetry,
  });
}

export const SECTIONS_MAX = 50;

export function usePageSections(routePath: string | null) {
  const { getAccessToken, userSub, ready } = useFlightDeckBasis();
  return useQuery<FlightDeckSection[]>({
    queryKey: [ROOT, userSub, "page-sections", routePath],
    enabled: ready && routePath !== null,
    queryFn: async () => {
      const token = await getAccessToken();
      const list = listOf<FlightDeckSection>(await authedGet<FlightDeckSection[]>(flightDeckServiceUrls.pageSections(routePath as string, SECTIONS_MAX), token));
      // Only real sections (the backend's negative ids are its own lists), kept in the order people see.
      return list.filter((s) => s && typeof s.sectionId === "number" && s.sectionId > 0);
    },
    staleTime: 60 * 1000,
    retry: httpRetry,
  });
}

/** The most contents one section's reorder list loads: a section holds far fewer. */
export const SECTION_REORDER_MAX = 500;

export function useAllSectionContents(sectionId: number | null) {
  const { getAccessToken, userSub, ready } = useFlightDeckBasis();
  return useQuery<FlightDeckContent[]>({
    queryKey: [ROOT, userSub, "section", "all", sectionId],
    enabled: ready && sectionId !== null,
    queryFn: async () => {
      const token = await getAccessToken();
      const raw = listOf<FlightDeckContent>(await authedGet<FlightDeckContent[]>(flightDeckServiceUrls.sectionContents(sectionId as number, SECTION_REORDER_MAX), token));
      const seen = new Set<number>();
      return raw.filter((c) => c && typeof c.contentId === "number" && typeof c.description === "string" && c.contentType !== "route_content" && !seen.has(c.contentId) && seen.add(c.contentId));
    },
    // Read afresh each time the list is opened: an order changed by another admin must not be built on.
    staleTime: 0,
    gcTime: 0,
    retry: httpRetry,
  });
}

export const SECTION_PAGE_SIZE = 12;

interface SectionPage {
  items: FlightDeckContent[];
  hasMore: boolean;
}

export function useSectionContents(sectionId: number) {
  const { getAccessToken, userSub, ready } = useFlightDeckBasis();
  return useInfiniteQuery({
    queryKey: [ROOT, userSub, "board", "section", sectionId],
    enabled: ready,
    initialPageParam: 0,
    queryFn: async ({ pageParam }): Promise<SectionPage> => {
      const token = await getAccessToken();
      // One more than a page, to know whether there is another.
      const raw = listOf<FlightDeckContent>(await authedGet<FlightDeckContent[]>(flightDeckServiceUrls.sectionPage(sectionId, SECTION_PAGE_SIZE + 1, pageParam), token));
      return { items: usableContents(raw.slice(0, SECTION_PAGE_SIZE), true), hasMore: raw.length > SECTION_PAGE_SIZE };
    },
    getNextPageParam: (last, _all, lastParam) => (last.hasMore ? lastParam + SECTION_PAGE_SIZE : undefined),
    staleTime: 30 * 1000,
    retry: httpRetry,
  });
}

/** How many items one lookup reads at a time, and the most it reads before giving up: 500 items in a section is far more than a section has. */
const LINK_PAGE = 50;
const LINK_MAX_PAGES = 10;

/** The item an address points at, found by reading its section 50 items at a time. Null when it is gone. Runs only when `enabled`. */
export function useLinkedContent(sectionId: number | null, contentId: number | null, enabled: boolean) {
  const { getAccessToken, userSub, ready } = useFlightDeckBasis();
  return useQuery<FlightDeckContent | null>({
    queryKey: [ROOT, userSub, "deep-link", sectionId, contentId],
    enabled: ready && enabled && sectionId !== null && contentId !== null,
    queryFn: async () => {
      const token = await getAccessToken();
      for (let page = 0; page < LINK_MAX_PAGES; page += 1) {
        const raw = listOf<FlightDeckContent>(await authedGet<FlightDeckContent[]>(flightDeckServiceUrls.sectionPage(sectionId as number, LINK_PAGE, page * LINK_PAGE), token));
        const found = usableContents(raw).find((c) => c.contentId === contentId);
        if (found) return found;
        if (raw.length < LINK_PAGE) return null;
      }
      return null;
    },
    staleTime: 0,
    gcTime: 0,
    retry: httpRetry,
  });
}
