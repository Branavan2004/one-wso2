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
  AwardIcon,
  BookOpenIcon,
  BriefcaseIcon,
  CalendarIcon,
  CodeIcon,
  GiftIcon,
  GlobeIcon,
  GraduationCapIcon,
  HandHeartIcon,
  HandshakeIcon,
  HeartIcon,
  LeafIcon,
  LightbulbIcon,
  MedalIcon,
  MicIcon,
  PenToolIcon,
  PresentationIcon,
  RocketIcon,
  ShieldCheckIcon,
  SmileIcon,
  SparklesIcon,
  StarIcon,
  TargetIcon,
  TrophyIcon,
  UsersIcon,
  type LucideIcon,
} from "@wso2/oxygen-ui-icons-react";

/** An icon a catalog manager can give a category: its Lucide name (what the backend stores), its words, its drawing. */
export interface CategoryIconOption {
  /** The Lucide icon's name in kebab-case, such as "graduation-cap". */
  readonly name: string;
  /** What the picker calls it, and the History too. */
  readonly label: string;
  /** The Lucide component that draws it, from `@wso2/oxygen-ui-icons-react`. */
  readonly Icon: LucideIcon;
}

/**
 * The icons a category can have, in the picker's order: learning, speaking and making first, then wins, people and
 * care, then the workplace and the year. The set lives here only: the backend checks a name's form, never this list,
 * so an icon is added or dropped here alone. A dropped one still stored on a category draws as the default.
 */
export const CATEGORY_ICONS: readonly CategoryIconOption[] = [
  { name: "graduation-cap", label: "Graduation cap", Icon: GraduationCapIcon },
  { name: "book-open", label: "Book", Icon: BookOpenIcon },
  { name: "lightbulb", label: "Lightbulb", Icon: LightbulbIcon },
  { name: "code", label: "Code", Icon: CodeIcon },
  { name: "presentation", label: "Presentation", Icon: PresentationIcon },
  { name: "mic", label: "Microphone", Icon: MicIcon },
  { name: "pen-tool", label: "Pen", Icon: PenToolIcon },
  { name: "trophy", label: "Trophy", Icon: TrophyIcon },
  { name: "medal", label: "Medal", Icon: MedalIcon },
  { name: "star", label: "Star", Icon: StarIcon },
  { name: "target", label: "Target", Icon: TargetIcon },
  { name: "rocket", label: "Rocket", Icon: RocketIcon },
  { name: "users", label: "People", Icon: UsersIcon },
  { name: "handshake", label: "Handshake", Icon: HandshakeIcon },
  { name: "heart", label: "Heart", Icon: HeartIcon },
  { name: "hand-heart", label: "Helping hand", Icon: HandHeartIcon },
  { name: "smile", label: "Smile", Icon: SmileIcon },
  { name: "leaf", label: "Leaf", Icon: LeafIcon },
  { name: "globe", label: "Globe", Icon: GlobeIcon },
  { name: "shield-check", label: "Shield", Icon: ShieldCheckIcon },
  { name: "briefcase", label: "Briefcase", Icon: BriefcaseIcon },
  { name: "calendar", label: "Calendar", Icon: CalendarIcon },
  { name: "gift", label: "Gift", Icon: GiftIcon },
  { name: "sparkles", label: "Sparkles", Icon: SparklesIcon },
];

/**
 * What a category with no icon shows: the award. It is not one of {@link CATEGORY_ICONS}: the picker offers it as
 * "Default", and choosing it stores no icon (null), so a later change of default reaches every such category.
 */
export const DEFAULT_CATEGORY_ICON: CategoryIconOption = { name: "award", label: "Default", Icon: AwardIcon };

const BY_NAME: ReadonlyMap<string, CategoryIconOption> = new Map(CATEGORY_ICONS.map((icon) => [icon.name, icon]));

/**
 * The name, when it is one of {@link CATEGORY_ICONS}; else null, the default. A category's icon as the picker starts
 * on it: no icon, an older backend's missing one and a name this set does not have all start on Default.
 */
export function knownCategoryIcon(name: string | null | undefined): string | null {
  return name && BY_NAME.has(name) ? name : null;
}

/** The drawing of a category's icon: its own for a name in the set, else the default's. */
export function categoryIconOf(name: string | null | undefined): LucideIcon {
  return (name && BY_NAME.get(name)?.Icon) || DEFAULT_CATEGORY_ICON.Icon;
}

/**
 * An icon in words, as the picker says it: "Default" for none (null, missing or empty), a name in the set by its
 * label, and any other name as it is, so the History never hides what was stored.
 */
export function categoryIconLabel(name: string | null | undefined): string {
  if (!name) return DEFAULT_CATEGORY_ICON.label;
  return BY_NAME.get(name)?.label ?? name;
}
