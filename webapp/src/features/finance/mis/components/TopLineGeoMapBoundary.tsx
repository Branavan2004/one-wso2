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

import { Component, type ReactNode } from "react";
import { Typography } from "@wso2/oxygen-ui";

// A lazy chunk that fails to load (an open tab asking for a chunk the last deploy
// replaced) must cost the map only, not the tables beside it. A retry cannot help:
// React.lazy keeps the rejected import, so only a reload fetches the new chunk.
export default class TopLineGeoMapBoundary extends Component<{ readonly children: ReactNode }, { readonly failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render(): ReactNode {
    if (!this.state.failed) return this.props.children;
    return (
      <Typography variant="caption" color="text.secondary" role="status">
        The map couldn&apos;t load. Reload the page to try again.
      </Typography>
    );
  }
}
