/*
 * Copyright (c) 2026 WSO2 LLC. (https://www.wso2.com).
 *
 * WSO2 LLC. licenses this file to you under the Apache License,
 * Version 2.0 (the "License"); you may not use this file except
 * in compliance with the License.
 * You may obtain a copy of the License at
 *
 * http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing,
 * software distributed under the License is distributed on an
 * "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY
 * KIND, either express or implied.  See the License for the
 * specific language governing permissions and limitations
 * under the License.
 */

// The Top Line Analysis views, in the order the MIS app shows them. The first
// is where the bare address lands. Each is its own address under
// `misPaths.topLineAnalysis`, so a view can be bookmarked and Back walks them.
export const MIS_TOP_LINE_TABS = [
  { slug: "summary", label: "Summary" },
  { slug: "arr-customer-buckets", label: "ARR Customer Buckets" },
  { slug: "deal-size-vs-customer-size", label: "Deal Size VS Customer Size" },
  { slug: "arr-by-industry", label: "ARR By Industry" },
  { slug: "customer-geo-spread", label: "Customer Geo Spread" },
  { slug: "treemaps", label: "Treemaps" },
] as const;

/**
 * The seventh view, which exists only while the service switches it on and the reader
 * holds its own privilege. It is the last tab and never the landing one.
 */
export const MIS_TOP_LINE_DISCOUNTS_TAB = { slug: "discounts-provided", label: "Discounts Provided" } as const;

export type MisTopLineTab = (typeof MIS_TOP_LINE_TABS)[number] | typeof MIS_TOP_LINE_DISCOUNTS_TAB;
