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

import { createElement, type JSX } from "react";
import { categoryIconOf } from "../util/categoryIcons";

interface CategoryIconProps {
  /** The category's icon name: null, missing or a name outside the set draws the default. */
  readonly name: string | null | undefined;
  /** In pixels; 20 by default. */
  readonly size?: number;
}

/**
 * A category's icon, for decoration only: hidden from assistive tech, never focusable, and drawn in the colour of
 * the text around it, so it follows the theme. The category's name says what it is.
 */
export default function CategoryIcon({ name, size = 20 }: CategoryIconProps): JSX.Element {
  // By createElement: each icon is a component defined once, in the set, which `<Icon />` of a value a call returned
  // would not show the linter.
  return createElement(categoryIconOf(name), {
    size,
    "aria-hidden": true,
    focusable: "false",
    style: { flexShrink: 0 },
  });
}
