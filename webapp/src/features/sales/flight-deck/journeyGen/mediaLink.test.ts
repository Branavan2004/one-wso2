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

import { describe, expect, it } from "vitest";
import { MEDIA_LINK_MAX } from "./journeyTypes";
import { classifyLink, isValidCoverPicture, isValidMediaLink, isVideoPlayerFrame, isWideFrame, mediaPlanOf, vimeoEmbed } from "./mediaLink";

describe("isValidMediaLink", () => {
  it.each([
    "https://www.youtube.com/watch?v=abcdefghijk",
    "https://youtu.be/abcdefghijk",
    "https://vimeo.com/123456",
    "https://example.com",
    "https://example.com:8443/a/b?c=d#e",
    "https://docs.google.com/presentation/d/abc123/edit",
    // A query or a fragment may follow the host at once, as in the server's rule.
    "https://example.com?q=1",
    "https://example.com/?q=1",
    "https://example.com#top",
    "https://example.com:8443?x=1",
    // The highest port there is, and a port written with leading zeros.
    "https://example.com:65535",
    "https://example.com:00080",
    // Something that only looks like a port, in the path or the query.
    "https://example.com/a:99999",
    "https://example.com?x=:99999",
  ])("accepts %s", (link) => expect(isValidMediaLink(link)).toBe(true));

  it.each([
    "",
    "   ",
    "http://example.com",
    "ftp://example.com",
    "javascript:alert(1)",
    "data:text/html,<script>alert(1)</script>",
    "//example.com",
    "example.com",
    "https://",
    "https://user:pass@example.com",
    "https://exa mple.com",
    "https://example.com/a b",
    "https://example.com/<script>",
    "https://example.com/\"quoted\"",
    "https://-example.com",
    "https://example.com:99999999",
    "https://example.com:65536",
    "https://example.com:70000/a?b=c",
    "https://example.com:0",
    "https://example.com:00000",
    "https://example.com?q=a b",
    "https://example.com?q=<b>",
    "https://example.com ?q=1",
    "https://user:pass@example.com?q=1",
    "http://example.com?q=1",
  ])("refuses %s", (link) => expect(isValidMediaLink(link)).toBe(false));

  it("refuses an address that is too long, and trims the one it is given", () => {
    expect(isValidMediaLink(`https://example.com/${"a".repeat(MEDIA_LINK_MAX)}`)).toBe(false);
    expect(isValidMediaLink("  https://example.com  ")).toBe(true);
  });
});

describe("hidden characters", () => {
  it("are not accepted in an address, as the server does not accept them", () => {
    for (const bad of ["https://example.com/a\u202Eb", "https://example.com/\u2066x", "https://example.com/a\u0001b", "https://example.com/a\u007Fb", "https://example.com/a\nb"]) expect(isValidMediaLink(bad)).toBe(false);
  });
});

describe("isValidCoverPicture", () => {
  it("is nothing, a library picture, or an https address", () => {
    for (const ok of ["", "  ", "scene:sunset", "scene:hud", "https://img.example.com/a.png"]) expect(isValidCoverPicture(ok)).toBe(true);
  });

  it("is not an unknown library picture, a page that is not https, or an address with a user name or spaces", () => {
    for (const bad of ["scene:", "scene:nope", "http://img.example.com/a.png", "javascript:alert(1)", "data:image/png;base64,AAAA", "https://img.example.com/a b.png", "https://user:pw@img.example.com/a.png", `https://example.com/${"a".repeat(MEDIA_LINK_MAX)}`]) expect(isValidCoverPicture(bad)).toBe(false);
  });
});

describe("classifyLink", () => {
  it("knows YouTube, Google files and anything else", () => {
    expect(classifyLink("https://www.youtube.com/watch?v=abcdefghijk")).toEqual({ contentType: "youtube", contentSubtype: null });
    expect(classifyLink("https://youtu.be/abcdefghijk")).toEqual({ contentType: "youtube", contentSubtype: null });
    expect(classifyLink("https://m.youtube.com/watch?v=abcdefghijk")).toEqual({ contentType: "youtube", contentSubtype: null });
    expect(classifyLink("https://docs.google.com/presentation/d/x/edit")).toEqual({ contentType: "slides", contentSubtype: null });
    expect(classifyLink("https://docs.google.com/spreadsheets/d/x/edit")).toEqual({ contentType: "gsheet", contentSubtype: null });
    expect(classifyLink("https://docs.google.com/document/d/x/edit")).toEqual({ contentType: "external", contentSubtype: "gdoc" });
    expect(classifyLink("https://example.com/page")).toEqual({ contentType: "external", contentSubtype: null });
    expect(classifyLink("not a link")).toEqual({ contentType: "external", contentSubtype: null });
  });

  it("does not take a look-alike address for YouTube", () => {
    expect(classifyLink("https://youtube.com.evil.example/watch?v=abcdefghijk").contentType).toBe("external");
    expect(classifyLink("https://notyoutube.com/watch?v=abcdefghijk").contentType).toBe("external");
  });
});

describe("vimeoEmbed", () => {
  it("frames a Vimeo page, with its privacy hash when it has one, and a player address", () => {
    expect(vimeoEmbed("https://vimeo.com/123456")).toBe("https://player.vimeo.com/video/123456");
    expect(vimeoEmbed("https://www.vimeo.com/123456/abcdef123")).toBe("https://player.vimeo.com/video/123456?h=abcdef123");
    expect(vimeoEmbed("https://player.vimeo.com/video/123456?h=abc")).toBe("https://player.vimeo.com/video/123456?h=abc");
    expect(vimeoEmbed("https://player.vimeo.com/video/123456")).toBe("https://player.vimeo.com/video/123456");
  });

  it("is nothing for anything else, including a look-alike", () => {
    expect(vimeoEmbed("https://vimeo.com/channels/staffpicks")).toBeNull();
    expect(vimeoEmbed("https://vimeo.com.evil.example/123456")).toBeNull();
    expect(vimeoEmbed("http://vimeo.com/123456")).toBeNull();
    expect(vimeoEmbed("https://player.vimeo.com/video/abc")).toBeNull();
    expect(vimeoEmbed("nonsense")).toBeNull();
  });
});

describe("mediaPlanOf", () => {
  const link = (address: string) => ({ kind: "link" as const, link: address, contentType: "", contentSubtype: "" });

  it("frames a video link at once", () => {
    expect(mediaPlanOf(link("https://www.youtube.com/watch?v=abcdefghijk"), [])).toEqual({ kind: "frame", src: "https://www.youtube.com/embed/abcdefghijk" });
    // A mobile YouTube address is framed like the desktop one, and a host that only ends in the name is not it.
    expect(mediaPlanOf(link("https://m.youtube.com/watch?v=abcdefghijk"), [])).toEqual({ kind: "frame", src: "https://www.youtube.com/embed/abcdefghijk" });
    expect(mediaPlanOf(link("https://m.youtube.com.evil.example/watch?v=abcdefghijk"), []).kind).not.toBe("frame");
    expect(mediaPlanOf(link("https://vimeo.com/123456"), [])).toEqual({ kind: "frame", src: "https://player.vimeo.com/video/123456" });
    expect(mediaPlanOf(link("https://docs.google.com/presentation/d/abc123/edit"), [])).toEqual({ kind: "frame", src: "https://docs.google.com/presentation/d/abc123/embed" });
  });

  it("frames a Google Drive video by its preview, whatever the share address ends with", () => {
    const drive = "https://drive.google.com/file/d/1hdUMOQdmArlCzVARtouUkTL1RhaESR4o/view?usp=sharing";
    expect(mediaPlanOf(link(drive), [])).toEqual({ kind: "frame", src: "https://drive.google.com/file/d/1hdUMOQdmArlCzVARtouUkTL1RhaESR4o/preview" });
    expect(mediaPlanOf(link("https://drive.google.com/open?id=1hdUMOQdmArlCzVARtouUkTL1RhaESR4o"), [])).toEqual({ kind: "frame", src: "https://drive.google.com/file/d/1hdUMOQdmArlCzVARtouUkTL1RhaESR4o/preview" });
  });

  it("checks any other page before framing it, and opens a blocked one in a new window", () => {
    expect(mediaPlanOf(link("https://example.com/page"), [])).toEqual({ kind: "check", link: "https://example.com/page" });
    expect(mediaPlanOf(link("https://wiki.example.com/page"), ["wiki.example.com"])).toMatchObject({ kind: "tab", why: "blocked" });
  });

  it("never frames an address that is not https", () => {
    expect(mediaPlanOf(link("http://example.com"), [])).toEqual({ kind: "tab", link: null, why: "unsafe" });
    expect(mediaPlanOf(link("javascript:alert(1)"), [])).toEqual({ kind: "tab", link: null, why: "unsafe" });
  });

  it("frames a Vimeo address of a Library content the way it frames the same address as a link", () => {
    expect(mediaPlanOf({ kind: "content", link: "https://vimeo.com/123456", contentType: "external", contentSubtype: "" }, [])).toEqual({ kind: "frame", src: "https://player.vimeo.com/video/123456" });
  });

  it("uses what the Library says about a Library content", () => {
    expect(mediaPlanOf({ kind: "content", link: "https://www.youtube.com/watch?v=abcdefghijk", contentType: "youtube", contentSubtype: "" }, [])).toEqual({ kind: "frame", src: "https://www.youtube.com/embed/abcdefghijk" });
    expect(mediaPlanOf({ kind: "content", link: "https://lms.example.com/c/1", contentType: "lms", contentSubtype: "" }, [])).toMatchObject({ kind: "tab", why: "course" });
  });

  it("has no address for a content that is not available", () => {
    expect(mediaPlanOf({ kind: "content", link: "", contentType: "", contentSubtype: "" }, [])).toEqual({ kind: "tab", link: null, why: "unsafe" });
  });
});

describe("isVideoPlayerFrame", () => {
  it("is YouTube and Vimeo players only, by their host", () => {
    expect(isVideoPlayerFrame("https://www.youtube.com/embed/abcdefghijk")).toBe(true);
    expect(isVideoPlayerFrame("https://www.youtube-nocookie.com/embed/abcdefghijk")).toBe(true);
    expect(isVideoPlayerFrame("https://player.vimeo.com/video/1")).toBe(true);
    expect(isVideoPlayerFrame("https://evilyoutube.com/embed/x")).toBe(false);
    expect(isVideoPlayerFrame("https://example.com/youtube.com/player.vimeo.com")).toBe(false);
    expect(isVideoPlayerFrame("https://docs.google.com/document/d/x/preview")).toBe(false);
    expect(isVideoPlayerFrame("nonsense")).toBe(false);
  });
});

describe("isWideFrame", () => {
  it("says whether a frame is a video or slide deck, or a document", () => {
    expect(isWideFrame("https://www.youtube.com/embed/abcdefghijk")).toBe(true);
    expect(isWideFrame("https://player.vimeo.com/video/1")).toBe(true);
    expect(isWideFrame("https://docs.google.com/presentation/d/x/embed")).toBe(true);
    expect(isWideFrame("https://docs.google.com/document/d/x/preview")).toBe(false);
    expect(isWideFrame("https://example.com/page")).toBe(false);
    expect(isWideFrame("nonsense")).toBe(false);
  });

  it("takes YouTube by its host, not by the end of a name", () => {
    expect(isWideFrame("https://evilyoutube.com/embed/x")).toBe(false);
    expect(isWideFrame("https://music.youtube.com/embed/x")).toBe(true);
    expect(isWideFrame("https://example.com/watch/youtube.com")).toBe(false);
  });
});
