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

import { sceneOfValue } from "../util/contentPicture";
import { viewerPlanOf, type ViewerPlan } from "../util/viewerPlan";
import type { MediaItem } from "./blockShapes";
import { MEDIA_LINK_MAX } from "./journeyTypes";

/** The same rule the server applies: https, a plain host (no user name or password), an optional port, then an optional path, query or fragment (which may follow the host at once), no spaces or markup. */
const MEDIA_LINK = /^https:\/\/[A-Za-z0-9]([A-Za-z0-9.-]*[A-Za-z0-9])?(:[0-9]{1,5})?([/?#][^\s<>"'\\]*)?$/;

/** Whether a text holds a control character, or one that changes the order text is read in (embedding, override and isolate controls). The server refuses the same ones. */
const hasHiddenCharacter = (text: string): boolean =>
  [...text].some((ch) => {
    const code = ch.codePointAt(0) as number;
    return code <= 0x1f || code === 0x7f || (code >= 0x202a && code <= 0x202e) || (code >= 0x2066 && code <= 0x2069);
  });

/** Whether an address may be kept: https, a plain host, a usable port, and no spaces or markup. The same rule as the server's. */
export const isValidMediaLink = (link: string): boolean => {
  const text = link.trim();
  if (text.length === 0 || text.length > MEDIA_LINK_MAX || !MEDIA_LINK.test(text) || hasHiddenCharacter(text)) return false;
  try {
    // The URL parser refuses a port above 65535 itself; port 0 it accepts, which no browser can connect to and the server refuses.
    const url = new URL(text);
    return url.protocol === "https:" && url.port !== "0";
  } catch {
    return false;
  }
};

/** A cover picture the server keeps: nothing (the default), a picture of the image library, or an https address. The same rule as the server's. */
export const isValidCoverPicture = (value: string): boolean => value.trim() === "" || sceneOfValue(value.trim()) !== null || isValidMediaLink(value);

/** The host of an address, in lower case, or "" when it is not one. */
const hostOf = (address: string): string => {
  try {
    return new URL(address).hostname.toLowerCase();
  } catch {
    return "";
  }
};

const isHostOrSubdomain = (host: string, name: string): boolean => host === name || host.endsWith(`.${name}`);

/** What kind of content a link is, in the words the Library uses, so that the viewer rules for a Library content apply to it too. */
export function classifyLink(link: string): { contentType: string; contentSubtype: string | null } {
  let url: URL;
  try {
    url = new URL(link);
  } catch {
    return { contentType: "external", contentSubtype: null };
  }
  const host = url.hostname.replace(/^www\./, "").toLowerCase();
  if (host === "youtube.com" || host === "m.youtube.com" || host === "youtu.be") return { contentType: "youtube", contentSubtype: null };
  if (host === "docs.google.com") {
    if (url.pathname.startsWith("/presentation/")) return { contentType: "slides", contentSubtype: null };
    if (url.pathname.startsWith("/spreadsheets/")) return { contentType: "gsheet", contentSubtype: null };
    if (url.pathname.startsWith("/document/")) return { contentType: "external", contentSubtype: "gdoc" };
  }
  return { contentType: "external", contentSubtype: null };
}

/** The address that frames a Vimeo video (a page of vimeo.com, or a player address), or null for anything else. */
export function vimeoEmbed(link: string): string | null {
  let url: URL;
  try {
    url = new URL(link);
  } catch {
    return null;
  }
  if (url.protocol !== "https:") return null;
  const host = url.hostname.replace(/^www\./, "").toLowerCase();
  if (host === "player.vimeo.com") {
    const id = url.pathname.match(/^\/video\/(\d{1,12})\/?$/)?.[1];
    const hash = url.searchParams.get("h");
    return id ? `https://player.vimeo.com/video/${id}${hash && /^[a-zA-Z0-9]+$/.test(hash) ? `?h=${hash}` : ""}` : null;
  }
  if (host !== "vimeo.com") return null;
  const m = url.pathname.match(/^\/(\d{1,12})(?:\/([a-zA-Z0-9]+))?\/?$/);
  return m ? `https://player.vimeo.com/video/${m[1]}${m[2] ? `?h=${m[2]}` : ""}` : null;
}

/** How a content of a "contents only" section is shown: framed large here, framed if the site allows it, or opened in a new window. */
export function mediaPlanOf(item: Pick<MediaItem, "kind" | "link" | "contentType" | "contentSubtype">, blocked: readonly string[]): ViewerPlan {
  // A Vimeo address is framed whether it was typed in as a link or is a Library content's: the same address behaves the same way.
  const vimeo = vimeoEmbed(item.link);
  if (vimeo) return { kind: "frame", src: vimeo };
  const kind = item.kind === "link" ? classifyLink(item.link) : { contentType: item.contentType, contentSubtype: item.contentSubtype || null };
  // A mobile YouTube address is the same video as the desktop one, but the embed rules know only the desktop host: it is planned as that.
  // The item keeps its own address for opening in a new window.
  const planned = item.link.replace(/^(https:\/\/)m\.youtube\.com(?=[/:?#]|$)/i, "$1www.youtube.com");
  return viewerPlanOf({ contentType: kind.contentType, contentSubtype: kind.contentSubtype, contentLink: planned }, blocked);
}

/** Whether the frame is wide like a video or a slide deck (16 by 9), or tall like a document. */
export function isWideFrame(src: string): boolean {
  const host = hostOf(src);
  if (host === "") return false;
  let path = "";
  try {
    path = new URL(src).pathname;
  } catch {
    return false;
  }
  return isHostOrSubdomain(host, "youtube.com") || host === "player.vimeo.com" || (host === "docs.google.com" && path.startsWith("/presentation/")) || host === "drive.google.com";
}

/** Whether a frame is a video player that is told where it is shown from (YouTube and Vimeo want it); every other frame is sent no referrer. */
export function isVideoPlayerFrame(src: string): boolean {
  const host = hostOf(src);
  return isHostOrSubdomain(host, "youtube.com") || isHostOrSubdomain(host, "youtube-nocookie.com") || host === "player.vimeo.com";
}
