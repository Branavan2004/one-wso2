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

import type { ConfirmationContent } from "@components/confirmation-dialog/ConfirmationDialog";

// The two questions people-app asks around editing personal details and
// emergency contacts, in its words. Shared so both cards ask them alike.

// Before saving: a save overwrites what the people operations team sees, and
// there is no undo.
export const CONFIRM_SAVE = {
  title: "Confirm save",
  text: "Are you sure you want to save these changes?",
  confirmLabel: "Save",
  confirmColor: "primary",
} as const satisfies Omit<ConfirmationContent, "confirmAction">;

// Before throwing an edit away — asked only when something was changed.
export const CONFIRM_DISCARD = {
  title: "Discard changes",
  text: "Are you sure you want to discard all unsaved changes? This action cannot be undone.",
  confirmLabel: "Discard",
  cancelLabel: "Keep changes",
  confirmColor: "error",
} as const satisfies Omit<ConfirmationContent, "confirmAction">;
