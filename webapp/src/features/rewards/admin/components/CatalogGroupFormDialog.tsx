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

import { useId, useState, type FormEvent, type JSX, type ReactNode } from "react";
import { Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, TextField } from "@wso2/oxygen-ui";
import type { RewardsAdminCategory, RewardsAdminSubcategory } from "@features/rewards/api/rewardsTypes";
import FieldHelp from "@features/rewards/components/FieldHelp";
import { knownCategoryIcon } from "@features/rewards/util/categoryIcons";
import { useSaveCategory, useSaveSubcategory } from "../api/useCatalogMutations";
import { checkGroupForm, toCategoryInput, toSubcategoryInput, type GroupFormValues } from "../util/catalogForm";
import { FORM_PAPER, useCatalogFormDialog } from "../util/useCatalogFormDialog";
import CatalogSaveAlert from "./CatalogSaveAlert";
import CategoryIconField from "./CategoryIconField";

/** The form's fields that can be wrong, top to bottom: the first of them is where focus goes. */
const FIELD_ORDER = ["name", "caption", "icon"] as const;

/**
 * What the dialog is for: a category (new, or the one to edit), a new sub-category (in the category it goes
 * under), or the sub-category to edit. An edit names no parent: an item never changes parent.
 */
type CatalogGroupFormDialogProps = {
  /** Called when the dialog should go: Cancel, a click outside, Escape, a saved item, Reload or Close. */
  readonly onClose: () => void;
} & (
  | { readonly kind: "CATEGORY"; readonly item?: RewardsAdminCategory; readonly categoryId?: undefined }
  | { readonly kind: "SUBCATEGORY"; readonly categoryId: string; readonly item?: undefined }
  | { readonly kind: "SUBCATEGORY"; readonly item: RewardsAdminSubcategory; readonly categoryId?: string }
);

const TITLES = {
  CATEGORY: { new: "New Category", edit: "Edit Category" },
  SUBCATEGORY: { new: "New Sub-category", edit: "Edit Sub-category" },
} as const;

/**
 * The form's starting values: empty for a new item, on Default, else the item's own. Only a category has a caption
 * and an icon; an icon the set does not have (or none, or an older backend's missing one) starts on Default.
 */
function valuesOf(item: RewardsAdminCategory | RewardsAdminSubcategory | undefined): GroupFormValues {
  if (!item) return { name: "", caption: "", icon: null };
  if (!("caption" in item)) return { name: item.name, caption: "", icon: null };
  return { name: item.name, caption: item.caption, icon: knownCategoryIcon(item.icon) };
}

/**
 * Add a category or a sub-category, or edit one: a Name, and for a category a Caption and an Icon (Default, or one of
 * the set). The icon is sent only when it was moved off the one the dialog opened on, so an edit that leaves it keeps
 * the stored one, even a name the set lacks. It is mounted only while it is open, so each opening starts from the item
 * as it was read then. It behaves as {@link ActivityFormDialog}
 * does: checked after the first Save and then as it is typed, a refused field shown on the field, every field
 * held and nothing able to close it while the request is in flight, a stale version answered with the server's
 * message and a Reload that reads the tree again, closes and drops the edit, a deleted item (404) answered with
 * the catalog's words and a Close, any other refusal (a busy catalog included) in an alert with the input kept.
 * An edit sends the version it was opened at, kept as it was then even if the tree behind the dialog is read again.
 */
export default function CatalogGroupFormDialog(props: CatalogGroupFormDialogProps): JSX.Element {
  const { kind, onClose } = props;
  const titleId = useId();
  const saveCategory = useSaveCategory();
  const saveSubcategory = useSaveSubcategory();
  const save = kind === "CATEGORY" ? saveCategory : saveSubcategory;
  // What was opened. An edit's id and version are read once, here, so a later render handing over the tree as it
  // was read again cannot make the save overwrite another person's change unseen.
  const [opened] = useState(props);
  // The values it opened on: the icon is sent only when it has moved off this one.
  const [initial] = useState(() => valuesOf(opened.item));
  const [values, setValues] = useState(initial);
  const form = useCatalogFormDialog({ save, kind, fieldOrder: FIELD_ORDER, onClose });
  const { pending, blocked, refusal, attempted, refOf, close } = form;
  const problems = attempted ? checkGroupForm(kind, values) : {};
  const problemOf = (field: keyof GroupFormValues): string | undefined =>
    problems[field] ?? (refusal?.field === field ? refusal.message : undefined);

  const set = <K extends keyof GroupFormValues>(field: K, value: GroupFormValues[K]) => {
    setValues((v) => ({ ...v, [field]: value }));
    form.edited(field);
  };

  const submit = (event: FormEvent) =>
    form.submit(
      event,
      () => checkGroupForm(kind, values),
      (done) => {
        if (opened.kind === "CATEGORY") {
          const input = toCategoryInput(values, initial.icon);
          saveCategory.mutate(
            opened.item ? { id: opened.item.id, version: opened.item.version, input } : { input },
            done,
          );
        } else {
          const input = toSubcategoryInput(values);
          saveSubcategory.mutate(
            opened.item
              ? { id: opened.item.id, version: opened.item.version, input }
              : { categoryId: opened.categoryId, input },
            done,
          );
        }
      },
    );

  const helperOf = (field: keyof GroupFormValues): ReactNode => {
    const problem = problemOf(field);
    return problem ? <FieldHelp error={problem} /> : undefined;
  };

  return (
    <Dialog
      open
      onClose={close}
      maxWidth="sm"
      fullWidth
      aria-labelledby={titleId}
      slotProps={{ paper: { ...FORM_PAPER, onSubmit: submit } }}
    >
      <DialogTitle id={titleId} component="h2">
        {TITLES[kind][opened.item ? "edit" : "new"]}
      </DialogTitle>
      <DialogContent>
        <Box sx={{ display: "flex", flexDirection: "column", gap: 2, pt: 1 }}>
          {save.isError && !refusal ? <CatalogSaveAlert error={save.error} onClose={onClose} /> : null}
          <TextField
            label="Name"
            required
            autoFocus
            fullWidth
            disabled={pending}
            value={values.name}
            onChange={(e) => set("name", e.target.value)}
            error={Boolean(problemOf("name"))}
            helperText={helperOf("name")}
            inputRef={refOf("name")}
          />
          {kind === "CATEGORY" ? (
            <TextField
              label="Caption"
              fullWidth
              disabled={pending}
              value={values.caption}
              onChange={(e) => set("caption", e.target.value)}
              error={Boolean(problemOf("caption"))}
              helperText={helperOf("caption")}
              inputRef={refOf("caption")}
            />
          ) : null}
          {kind === "CATEGORY" ? (
            <CategoryIconField
              value={values.icon}
              onChange={(icon) => set("icon", icon)}
              disabled={pending}
              error={problemOf("icon")}
              inputRef={refOf("icon")}
            />
          ) : null}
        </Box>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={close} disabled={pending}>
          Cancel
        </Button>
        <Button type="submit" variant="contained" disabled={pending || blocked}>
          {pending ? "Saving…" : "Save"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
