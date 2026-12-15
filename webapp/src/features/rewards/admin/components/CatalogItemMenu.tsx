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

import { useId, useState, type JSX, type ReactNode, type Ref } from "react";
import { Link as RouterLink } from "react-router";
import { IconButton, ListItemIcon, ListItemText, Menu, MenuItem } from "@wso2/oxygen-ui";
import {
  ArchiveIcon,
  ArchiveRestoreIcon,
  ArrowDownIcon,
  ArrowUpIcon,
  EllipsisIcon,
  HistoryIcon,
  PencilIcon,
  Trash2Icon,
} from "@wso2/oxygen-ui-icons-react";
import { rewardsAdminPaths } from "../rewardsAdminItems";
import { deleteBlock, restoreBlock, retireBlock, type CatalogNode, type SiblingPlace } from "../util/catalogTree";

/** What a menu item asks the page to do besides Edit: a move at once, or a write the page confirms first. */
export type CatalogMenuAction = "up" | "down" | "retire" | "restore" | "delete";

const ICON_SIZE = 16;

/** One item of the menu. A `reason` makes it disabled and is shown under its label: what stands in its way. */
interface Entry {
  readonly label: string;
  readonly icon: ReactNode;
  /** Why it is not open, or null when it is. */
  readonly reason?: string | null;
  readonly danger?: boolean;
  /** What it does; a link has none. */
  readonly run?: () => void;
  /** Where it goes, for a link. */
  readonly to?: string;
}

interface CatalogItemMenuProps {
  readonly node: CatalogNode;
  /** Where the item stands among those it is moved among: the ends have no move one way. */
  readonly place: SiblingPlace;
  /** Called for Edit. */
  readonly onEdit: () => void;
  /** Called for a move, Retire, Restore or Delete that is open. */
  readonly onAction: (action: CatalogMenuAction) => void;
  /** Holds the menu button: a move is under way, and acting on the tree now would act on what it is changing. */
  readonly disabled?: boolean;
  /** The menu button, so that focus can be given back to it. */
  readonly buttonRef?: Ref<HTMLButtonElement>;
}

/**
 * The actions of one catalog item, in a menu named for its row ("Actions for Fire marshal"). An action the backend
 * would refuse is shown disabled with its reason under its label (plan's call 13), so the manager is told why not
 * rather than finding the item missing. What is offered depends on the item:
 *
 *   automatic (tenure)  History only: every write to it is refused.
 *   retired             Restore, Delete and History. It is off the claim form, so it is not edited or moved.
 *   active              Edit, Move up, Move down, Retire, Delete and History.
 */
export default function CatalogItemMenu({
  node,
  place,
  onEdit,
  onAction,
  disabled = false,
  buttonRef,
}: CatalogItemMenuProps): JSX.Element {
  const menuId = useId();
  const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null);
  const close = () => setAnchorEl(null);

  const history: Entry = {
    label: "History",
    icon: <HistoryIcon size={ICON_SIZE} aria-hidden="true" />,
    to: rewardsAdminPaths.catalogHistory({ entityType: node.kind, entityId: node.id }),
  };
  const remove: Entry = {
    label: "Delete",
    icon: <Trash2Icon size={ICON_SIZE} aria-hidden="true" />,
    reason: deleteBlock(node),
    danger: true,
    run: () => onAction("delete"),
  };

  let entries: readonly Entry[];
  if (node.automatic) {
    entries = [history];
  } else if (!node.active) {
    entries = [
      {
        label: "Restore",
        icon: <ArchiveRestoreIcon size={ICON_SIZE} aria-hidden="true" />,
        reason: restoreBlock(node),
        run: () => onAction("restore"),
      },
      remove,
      history,
    ];
  } else {
    entries = [
      { label: "Edit", icon: <PencilIcon size={ICON_SIZE} aria-hidden="true" />, run: onEdit },
      {
        label: "Move up",
        icon: <ArrowUpIcon size={ICON_SIZE} aria-hidden="true" />,
        reason: place.first ? "Already first." : null,
        run: () => onAction("up"),
      },
      {
        label: "Move down",
        icon: <ArrowDownIcon size={ICON_SIZE} aria-hidden="true" />,
        reason: place.last ? "Already last." : null,
        run: () => onAction("down"),
      },
      {
        label: "Retire",
        icon: <ArchiveIcon size={ICON_SIZE} aria-hidden="true" />,
        reason: retireBlock(node),
        run: () => onAction("retire"),
      },
      remove,
      history,
    ];
  }

  return (
    <>
      <IconButton
        ref={buttonRef}
        disabled={disabled}
        aria-label={`Actions for ${node.name}`}
        aria-haspopup="menu"
        aria-controls={anchorEl ? menuId : undefined}
        aria-expanded={anchorEl !== null}
        size="small"
        onClick={(e) => setAnchorEl(e.currentTarget)}
      >
        <EllipsisIcon size={ICON_SIZE} aria-hidden="true" />
      </IconButton>
      <Menu
        id={menuId}
        anchorEl={anchorEl}
        open={anchorEl !== null}
        onClose={close}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
        transformOrigin={{ vertical: "top", horizontal: "right" }}
        // A blocked item stays in the arrow-key order: it is the reason under it that explains the menu, and a
        // keyboard or screen-reader user cannot hear a reason on an item they cannot reach (plan's call 13).
        slotProps={{ list: { disabledItemsFocusable: true } }}
      >
        {entries.map((entry) => {
          const common = {
            disabled: Boolean(entry.reason),
            // MenuItem does not wrap by default, and a reason is a sentence: let it wrap inside a width that a
            // phone's popover can hold, instead of running past the edge of the screen.
            sx: { whiteSpace: "normal", maxWidth: 320, ...(entry.danger ? { color: "error.main" } : {}) },
          };
          const content = (
            <>
              <ListItemIcon sx={{ color: "inherit" }}>{entry.icon}</ListItemIcon>
              <ListItemText
                primary={entry.label}
                secondary={entry.reason ?? undefined}
                slotProps={{ secondary: { variant: "caption" } }}
              />
            </>
          );
          return entry.to ? (
            <MenuItem key={entry.label} {...common} component={RouterLink} to={entry.to} onClick={close}>
              {content}
            </MenuItem>
          ) : (
            <MenuItem
              key={entry.label}
              {...common}
              onClick={() => {
                // A disabled item takes no pointer events, but nothing here should depend on that.
                if (entry.reason) return;
                close();
                entry.run?.();
              }}
            >
              {content}
            </MenuItem>
          );
        })}
      </Menu>
    </>
  );
}
