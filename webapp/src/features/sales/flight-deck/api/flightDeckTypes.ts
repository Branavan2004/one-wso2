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


// Only the fields Home reads; the backend sends more.

/** One Flight Deck content item, as GET /contents and GET /trending-contents return it. */
/** How a piece of text is styled. For a note, `htmlContent` is its rich text. */
export interface CustomStylingInfo {
  fontWeight?: string;
  fontStyle?: string;
  underline?: boolean;
  color?: string;
  background?: string;
  fontSize?: number;
  fontFamily?: string;
  richText?: boolean;
  htmlContent?: string;
}

/** The custom styling of a content (its note) or a page (its title and description). Other keys are kept as they are. */
export interface CustomTheme {
  title?: CustomStylingInfo;
  description?: CustomStylingInfo;
  note?: CustomStylingInfo;
  cropSizing?: CropSizing;
}

/** The part of a banner picture to show, in the picture's own pixels. */
export interface CropSizing {
  width: number;
  height: number;
  x: number;
  y: number;
}

export interface FlightDeckContent {
  /** True for an item built from a Home card's saved copy: its likes, comments and like state were not read, so they are not shown. */
  countsUnknown?: boolean;
  contentId: number;
  contentLink: string;
  /** "slides", "youtube", "page", "gsheet", "lms", "salesforce", "external" or "route_content". */
  contentType: string;
  /** For "external" items: "generic", "pdf", "video" or "gdoc". */
  contentSubtype: string | null;
  description: string;
  customContentTheme?: CustomTheme | null;
  note?: string;
  /** The cover an admin chose: an https picture address or "scene:" and a flight picture name; empty for none. */
  thumbnail?: string | null;
  sectionId?: number | null;
  /** When an admin last checked it was still right, in the same format as `createdOn`; missing or null when never. */
  lastVerifiedOn?: string | null;
  likesCount: number;
  status?: boolean;
  commentCount: number;
  tags?: string[];
  /** When it was added, as "YYYY-MM-DD HH:MM:SS.ffffff" in UTC. */
  createdOn: string;
  isVisible?: boolean;
}

/** One customer shown in the Customer spotlight, as GET /testimonials returns it. */
export interface FlightDeckTestimonial {
  id: number;
  logoUrl: string;
  name: string;
  subTitle: string | null;
  websiteUrl: string;
  linkLabel: string;
  /** True for a customer story that may be shared outside the company. The Home card labels it "Can share externally" when true and "Internal only" when not. */
  isShareable?: boolean;
}

/** One comment on an item, as GET /comments returns it. */
export interface FlightDeckComment {
  commentId: number;
  comment: string;
  /** "YYYY-MM-DD HH:MM:SS.ffffff" in UTC. */
  createdOn: string;
  userName: string;
  userEmail: string;
  userThumbnail: string | null;
}

/** A colleague, as GET /employees/search returns one. */
export interface FlightDeckPerson {
  firstName: string;
  lastName: string;
  workEmail: string;
  team?: string | null;
  employeeThumbnail?: string | null;
}

/** Someone who liked an item, as GET /contents/{id}/likes returns them. */
export interface FlightDeckLiker {
  email: string;
  firstName: string | null;
  lastName: string | null;
  thumbnail: string | null;
}

/** A button an admin put on a content, as GET /contents/{id}/custom-buttons returns it. */
export interface FlightDeckCustomButton {
  id: number;
  contentId: string;
  /** The words on it; empty when it has only an icon. */
  label: string;
  /** "none", "link", "record", "document", "presentation", "brochure" or "article". */
  icon?: string | null;
  /** What it does: "link" opens the address, "download" downloads the file. */
  action: string;
  actionValue?: string | null;
  isVisible: boolean;
  order: number;
}

/** A tag that content can carry, as GET /tags returns it. */
export interface FlightDeckTag {
  tagName: string;
  color: string;
}

/** One page in Flight Deck's navigation, with the pages under it, as GET /routes returns the tree. */
export interface FlightDeckRoute {
  routeId: number;
  path: string;
  menuItem: string;
  routeOrder: number;
  children: FlightDeckRoute[];
  /** False for a page that is hidden from most people. */
  isRouteVisible?: boolean;
  /** The picture an admin chose for the page: "scene:" and a flight picture's name, or an https address. */
  thumbnail?: string | null;
}

/** One page's own details, as GET /routes?routePath= returns them. */
export interface FlightDeckPageDetails {
  routeId?: number;
  title: string;
  description?: string;
  thumbnail?: string;
  customPageTheme?: CustomTheme | null;
  /** Whether the page shows the cards of the pages under it (and the Add Content card, for admins). */
  isVisible?: boolean;
  routeContents?: FlightDeckContent[];
}

/** A group of contents on a page, as GET /routes/sections returns it. */
export interface FlightDeckSection {
  sectionId: number;
  title: string;
  description?: string;
  /** "section", "image" or "vertical". */
  sectionType: string;
  imageUrl?: string;
  redirectUrl?: string;
  tags?: string;
  customSectionTheme?: CustomTheme | null;
  sectionOrder: number;
}

/** One content as the admin list shows it, with where it lives. */
export interface AdminContentRow {
  contentId: number;
  description: string | null;
  contentLink: string | null;
  contentType: string | null;
  contentSubtype: string | null;
  /** Comma separated. */
  tags: string | null;
  note: string | null;
  thumbnail: string | null;
  isVisible: boolean;
  /** A second copy of a content that is also somewhere else: left out of What's new, Trending and the Content tab. */
  isReused?: boolean;
  createdOn: string | null;
  createdBy: string | null;
  lastVerifiedOn: string | null;
  lastVerifiedBy: string | null;
  /** When an admin marked it as a must-read, or null when it is not one. */
  /** The content's custom styling, as JSON text (its rich-text note is inside). */
  stylingInfo: string | null;
  mustReadSince: string | null;
  sectionId: number | null;
  sectionTitle: string | null;
  pageId: number | null;
  pageName: string | null;
  pagePath: string | null;
}

/** One page of the admin list, with the counts its filters show. */
export interface AdminContentPage {
  items: AdminContentRow[];
  total: number;
  /** Matching contents people can see, ignoring the status filter. */
  published: number;
  /** Matching contents that are hidden, ignoring the status filter. */
  hidden: number;
  /** Matching visible contents last verified over 30 days ago, or never, ignoring the status filter. */
  toReview: number;
  /** Matching contents marked as must-reads, ignoring the status filter. */
  mustReads: number;
}
