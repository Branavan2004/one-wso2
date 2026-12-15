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

import { useId, useImperativeHandle, useRef, type JSX, type Ref } from "react";
import { Box, Button, Card, CardContent, Chip, Typography } from "@wso2/oxygen-ui";
import { PlusIcon } from "@wso2/oxygen-ui-icons-react";
import CategoryIcon from "@features/rewards/components/CategoryIcon";
import CoinBadge from "@features/rewards/components/CoinBadge";
import type { RewardsCatalogKind } from "@features/rewards/api/rewardsTypes";
import { limitLabel } from "@features/rewards/util/catalogView";
import {
  addBlock,
  approverOptionLabel,
  type ActivityRow,
  type CatalogNode,
  type CategoryRow,
  type FormTarget,
  type SubcategoryRow,
} from "../util/catalogTree";
import CatalogItemMenu, { type CatalogMenuAction } from "./CatalogItemMenu";

/** What the page can ask of the tree: to put focus on an item's menu button, which only the tree can find. */
export interface CatalogTreeHandle {
  /**
   * Focuses the menu button of the item of this kind and id: an id is unique only within a kind, so a category and
   * a sub-category can share one. False when no such row is on screen (or it is held).
   */
  readonly focusMenu: (kind: RewardsCatalogKind, id: string) => boolean;
}

interface CatalogTreeProps {
  /** What is on screen, in shelf order (see visibleCatalog). */
  readonly rows: readonly CategoryRow[];
  /** Called to open the form of an edit or an add. */
  readonly onForm: (target: FormTarget) => void;
  /** Called for a move, Retire, Restore or Delete that its menu offered. */
  readonly onAction: (action: CatalogMenuAction, node: CatalogNode) => void;
  /** A move is under way: every row's menu is held and the tree says it is busy. */
  readonly busy: boolean;
  /** Receives the {@link CatalogTreeHandle}. */
  readonly ref?: Ref<CatalogTreeHandle>;
}

/** What the rows below the tree share: whether the menus are held, and where each menu's button is kept. */
interface MenuProps {
  readonly busy: boolean;
  /** The `ref` of the menu button of the item of this kind and id. */
  readonly buttonRef: (kind: RewardsCatalogKind, id: string) => (button: HTMLButtonElement | null) => void;
}

/** What the tree keeps a menu button by: the kind with the id, as an id is unique only within a kind. */
const menuKey = (kind: RewardsCatalogKind, id: string): string => `${kind}:${id}`;

/** A retired row is greyed, and says so in a word as well: grey alone is no signal. */
const retiredColor = (node: CatalogNode): string => (node.active ? "text.primary" : "text.secondary");

function RetiredChip(): JSX.Element {
  return <Chip size="small" variant="outlined" label="Retired" />;
}

interface AddButtonProps {
  /** What it says: "Add sub-category". */
  readonly label: string;
  /** Names the row it adds to, as a button repeated down the page must. */
  readonly accessibleName: string;
  /** Why nothing can be added, or null. It shows beside the disabled button, which cannot show it on its own. */
  readonly reason: string | null;
  /** A move is under way: nothing is added until it has settled. */
  readonly busy: boolean;
  readonly onClick: () => void;
}

function AddButton({ label, accessibleName, reason, busy, onClick }: AddButtonProps): JSX.Element {
  const reasonId = useId();
  return (
    <Box sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 1.5 }}>
      <Button
        size="small"
        startIcon={<PlusIcon size={14} aria-hidden="true" />}
        aria-label={accessibleName}
        aria-describedby={reason ? reasonId : undefined}
        disabled={busy || reason !== null}
        onClick={onClick}
      >
        {label}
      </Button>
      {reason ? (
        <Typography id={reasonId} variant="caption" color="text.secondary">
          {reason}
        </Typography>
      ) : null}
    </Box>
  );
}

/** One activity: its name and marks, what it pays, how often, who approves, and its menu. */
function ActivityLine({
  row,
  subcategory,
  onForm,
  onAction,
  menu,
}: {
  readonly row: ActivityRow;
  readonly subcategory: SubcategoryRow["subcategory"];
  readonly onForm: CatalogTreeProps["onForm"];
  readonly onAction: CatalogTreeProps["onAction"];
  readonly menu: MenuProps;
}): JSX.Element {
  const { node, place, activity } = row;
  return (
    <Box
      component="li"
      sx={{
        display: "flex",
        alignItems: "center",
        gap: 1.5,
        py: 1,
        borderTop: 1,
        borderColor: "divider",
        color: retiredColor(node),
      }}
    >
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Box sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 1 }}>
          <Typography component="span" variant="subtitle2" color="inherit">
            {activity.name}
          </Typography>
          {activity.hackathon ? <Chip size="small" variant="outlined" label="Hackathon" /> : null}
          {node.active ? null : <RetiredChip />}
        </Box>
        <Box sx={{ display: "flex", flexWrap: "wrap", columnGap: 2, color: "text.secondary" }}>
          <Typography component="span" variant="caption" color="inherit">
            {limitLabel(activity)}
          </Typography>
          <Typography component="span" variant="caption" color="inherit">
            {approverOptionLabel(activity.approver)}
          </Typography>
        </Box>
      </Box>
      <CoinBadge coins={activity.coins} />
      <CatalogItemMenu
        node={node}
        place={place}
        disabled={menu.busy}
        buttonRef={menu.buttonRef(node.kind, node.id)}
        onEdit={() =>
          onForm({ kind: "ACTIVITY", subcategory: { id: subcategory.id, name: subcategory.name }, item: activity })
        }
        onAction={(action) => onAction(action, node)}
      />
    </Box>
  );
}

/** One sub-category: its name and menu, the activities shown in it, and "Add activity". */
function SubcategoryBlock({
  row,
  onForm,
  onAction,
  menu,
}: {
  readonly row: SubcategoryRow;
  readonly onForm: CatalogTreeProps["onForm"];
  readonly onAction: CatalogTreeProps["onAction"];
  readonly menu: MenuProps;
}): JSX.Element {
  const { node, place, subcategory, activities } = row;
  return (
    <Box sx={{ display: "flex", flexDirection: "column", gap: 0.5 }}>
      <Box sx={{ display: "flex", alignItems: "center", gap: 1, color: retiredColor(node) }}>
        <Typography component="h3" variant="subtitle1" color="inherit" sx={{ m: 0, flex: "0 1 auto" }}>
          {subcategory.name}
        </Typography>
        {node.active ? null : <RetiredChip />}
        <Box sx={{ ml: "auto" }}>
          <CatalogItemMenu
            node={node}
            place={place}
            disabled={menu.busy}
            buttonRef={menu.buttonRef(node.kind, node.id)}
            onEdit={() => onForm({ kind: "SUBCATEGORY", item: subcategory })}
            onAction={(action) => onAction(action, node)}
          />
        </Box>
      </Box>
      {activities.length > 0 ? (
        <Box component="ul" sx={{ listStyle: "none", m: 0, p: 0 }}>
          {activities.map((activity) => (
            <ActivityLine
              key={activity.node.id}
              row={activity}
              subcategory={subcategory}
              onForm={onForm}
              onAction={onAction}
              menu={menu}
            />
          ))}
        </Box>
      ) : (
        <Typography variant="body2" color="text.secondary">
          No activities to show.
        </Typography>
      )}
      <AddButton
        label="Add activity"
        accessibleName={`Add activity to ${subcategory.name}`}
        reason={addBlock(node)}
        busy={menu.busy}
        onClick={() => onForm({ kind: "ACTIVITY", subcategory: { id: subcategory.id, name: subcategory.name } })}
      />
    </Box>
  );
}

/**
 * The catalog as a tree of outlined cards: a card per category, its icon (decoration only) beside its name, with its
 * sub-categories and their activities inside. Every row has its menu; a retired row is greyed and chipped "Retired".
 * Under a retired category or sub-category "Add …" is disabled and says why. While `busy` (a move is under way)
 * every menu and every "Add …" is held, so no edit, retire, delete or add is begun on a version the move is about to
 * change, and the tree is `aria-busy`.
 *
 * The tree keeps each menu's button by its item's kind and id and hands the page a {@link CatalogTreeHandle} to
 * focus one: a row that moved, or whose neighbour's removal took its place, loses the focus its button had.
 */
export default function CatalogTree({ rows, onForm, onAction, busy, ref }: CatalogTreeProps): JSX.Element {
  const buttons = useRef(new Map<string, HTMLButtonElement>());
  const menu: MenuProps = {
    busy,
    buttonRef: (kind, id) => (button) => {
      if (button) buttons.current.set(menuKey(kind, id), button);
      else buttons.current.delete(menuKey(kind, id));
    },
  };
  useImperativeHandle(ref, () => ({
    focusMenu: (kind, id) => {
      const button = buttons.current.get(menuKey(kind, id));
      if (!button || button.disabled) return false;
      button.focus();
      return true;
    },
  }));
  return (
    <Box sx={{ display: "flex", flexDirection: "column", gap: 2 }} aria-busy={busy}>
      {rows.map(({ node, place, category, subcategories }) => (
        <Card key={node.id} variant="outlined" sx={{ borderRadius: 1.5 }}>
          <CardContent sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
            <Box
              sx={{
                display: "flex",
                alignItems: "flex-start",
                gap: 1,
                color: retiredColor(node),
                // The icon leads the row, level with the name's first line, so a long name wraps beside it.
                "& > svg": { color: "text.secondary", mt: 0.75 },
              }}
            >
              <CategoryIcon name={category.icon} />
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Box sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 1 }}>
                  <Typography component="h2" variant="h6" color="inherit" sx={{ m: 0 }}>
                    {category.name}
                  </Typography>
                  {node.active ? null : <RetiredChip />}
                </Box>
                {category.caption ? (
                  <Typography variant="body2" color="text.secondary">
                    {category.caption}
                  </Typography>
                ) : null}
              </Box>
              <CatalogItemMenu
                node={node}
                place={place}
                disabled={busy}
                buttonRef={menu.buttonRef(node.kind, node.id)}
                onEdit={() => onForm({ kind: "CATEGORY", item: category })}
                onAction={(action) => onAction(action, node)}
              />
            </Box>
            {subcategories.length === 0 ? (
              <Typography variant="body2" color="text.secondary">
                No sub-categories to show.
              </Typography>
            ) : null}
            {subcategories.map((subcategory) => (
              <SubcategoryBlock
                key={subcategory.node.id}
                row={subcategory}
                onForm={onForm}
                onAction={onAction}
                menu={menu}
              />
            ))}
            <AddButton
              label="Add sub-category"
              accessibleName={`Add sub-category to ${category.name}`}
              reason={addBlock(node)}
              busy={busy}
              onClick={() => onForm({ kind: "SUBCATEGORY", categoryId: category.id })}
            />
          </CardContent>
        </Card>
      ))}
    </Box>
  );
}
