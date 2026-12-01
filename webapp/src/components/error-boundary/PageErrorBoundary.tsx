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

import { Component, type ErrorInfo, type ReactNode } from "react";
import ErrorNotice from "@components/error-notice/ErrorNotice";

// Keeps one page's crash to that page.
//
// Without a boundary, an error thrown while rendering any screen unmounts the
// whole tree, and One WSO2 goes blank — top bar and side rail included — until
// a reload. This sits around the page area only, so the reader still has the
// rail to go somewhere else, and moving there (a new `resetKey`) clears it.
//
// The cause is deliberately not shown: a render crash is a programming error,
// and "Cannot read properties of undefined" tells a reader nothing they can
// act on. It goes to the console for whoever investigates.
interface Props {
  readonly children: ReactNode;
  /** Changing this clears a caught failure — pass the current path. */
  readonly resetKey: string;
}

interface State {
  readonly failed: boolean;
  readonly failedAt: string | null;
}

export default class PageErrorBoundary extends Component<Props, State> {
  state: State = { failed: false, failedAt: null };

  static getDerivedStateFromError(): Partial<State> {
    return { failed: true };
  }

  static getDerivedStateFromProps(props: Props, state: State): Partial<State> | null {
    if (state.failed && state.failedAt === null) return { failedAt: props.resetKey };
    if (state.failed && state.failedAt !== props.resetKey) return { failed: false, failedAt: null };
    return null;
  }

  componentDidCatch(error: unknown, info: ErrorInfo): void {
    console.error("A page crashed while rendering", error, info.componentStack);
  }

  private readonly retry = (): void => {
    this.setState({ failed: false, failedAt: null });
  };

  render(): ReactNode {
    if (!this.state.failed) return this.props.children;
    return (
      <ErrorNotice onRetry={this.retry}>
        This page ran into a problem and couldn&apos;t be shown. Retry, or use the menu to go
        somewhere else.
      </ErrorNotice>
    );
  }
}
