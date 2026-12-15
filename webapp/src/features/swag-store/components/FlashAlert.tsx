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

import { useEffect, useRef, useState, type FocusEvent, type JSX, type ReactNode } from "react";
import { Alert } from "@wso2/oxygen-ui";

/** How long a short confirmation stays on screen. */
export const FLASH_MS = 2000;

/** How long a longer one, such as "Order placed…", stays: there is more to read. */
export const FLASH_LONG_MS = 3000;

interface FlashAlertProps {
  readonly children: ReactNode;
  /** Called after `ms`, or when the shopper closes it: the caller stops rendering it. */
  readonly onDismiss: () => void;
  /** How long it stays. FLASH_MS by default. */
  readonly ms?: number;
  /** A button or link beside the message, such as View cart. It takes the close button's place. */
  readonly action?: ReactNode;
}

/**
 * A success confirmation that goes by itself after a few seconds. It waits
 * while the pointer is over it or focus is inside it, so its action can still be used.
 */
export default function FlashAlert({ children, onDismiss, action, ms = FLASH_MS }: FlashAlertProps): JSX.Element {
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const held = hovered || focused;
  // The latest callback, so a parent re-render doesn't restart the timer.
  const dismiss = useRef(onDismiss);
  useEffect(() => {
    dismiss.current = onDismiss;
  });
  useEffect(() => {
    if (held) return undefined;
    const timer = window.setTimeout(() => dismiss.current(), ms);
    return () => window.clearTimeout(timer);
  }, [held, ms]);

  const release = (e: FocusEvent<HTMLDivElement>) => {
    if (!e.currentTarget.contains(e.relatedTarget)) setFocused(false);
  };
  return (
    <Alert
      severity="success"
      role="status"
      action={action}
      onClose={onDismiss}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={release}
    >
      {children}
    </Alert>
  );
}
