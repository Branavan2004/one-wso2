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

/** A Library item placed in a stage: the stage's materials. */
export interface JourneyMaterial {
  contentId: number;
  name: string;
  contentType: string;
  contentLink: string;
  note: string | null;
}

/** A section written for a stage: one block of content. */
export interface JourneySection {
  id: number;
  title: string;
  block: unknown;
}

export interface JourneyStage {
  key: string;
  number: string;
  title: string;
  question: string | null;
  summary: string | null;
  internalOnly: boolean;
  materials: JourneyMaterial[];
  sections: JourneySection[];
  /** Identifies the list of sections as read; sent back when saving so a change by someone else is not overwritten. */
  sectionsRevision: string;
}

export interface Journey {
  code: string;
  name: string;
  status: "DRAFT" | "PUBLISHED";
  stages: JourneyStage[];
}

/** A product that has a journey, for the lists that link to one. */
export interface JourneyProduct {
  code: string;
  name: string;
  status: "DRAFT" | "PUBLISHED";
  scene: string;
  stageCount: number;
}

/** A Library item that belongs to a product, for its All content view. */
export interface ProductItem {
  contentId: number;
  name: string;
  contentType: string;
  contentLink: string;
  tags: string[];
}

export interface ProductContentPage {
  items: ProductItem[];
  total: number;
}
