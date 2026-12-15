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

import { useState } from "react";
import { Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle, Typography } from "@wso2/oxygen-ui";
import { GripVerticalIcon } from "@wso2/oxygen-ui-icons-react";
import { closestCenter, DndContext, KeyboardSensor, PointerSensor, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { movedOrder } from "./reorder";
import { serverReason } from "./serverReason";

export interface ReorderItem {
  id: number;
  label: string;
  note?: string;
}

function Row({ item, disabled }: { item: ReorderItem; disabled: boolean }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: item.id, disabled });
  return (
    <Box
      ref={setNodeRef}
      role="listitem"
      sx={{ display: "flex", alignItems: "center", gap: 1.5, px: 1.5, py: 1, mb: 1, border: 1, borderColor: isDragging ? "primary.main" : "divider", borderRadius: "14px", bgcolor: "background.paper", opacity: disabled ? 0.6 : 1, boxShadow: isDragging ? 4 : 0, position: "relative", zIndex: isDragging ? 2 : 0, transform: CSS.Transform.toString(transform), transition }}
    >
      <Box component="button" type="button" aria-label={`Drag ${item.label}`} disabled={disabled} {...attributes} {...listeners} sx={{ display: "grid", placeItems: "center", p: 0.5, border: 0, bgcolor: "transparent", color: "text.secondary", cursor: disabled ? "default" : "grab", touchAction: "none", borderRadius: "12px", "&:focus-visible": { outline: "2px solid", outlineColor: "primary.main" } }}>
        <GripVerticalIcon size={18} aria-hidden />
      </Box>
      <Box sx={{ minWidth: 0 }}>
        <Typography sx={{ fontWeight: 600, overflowWrap: "anywhere" }}>{item.label}</Typography>
        {item.note && <Typography variant="caption" color="text.secondary">{item.note}</Typography>}
      </Box>
    </Box>
  );
}

/** Also works by keyboard. The order is saved on drop; if that fails the list goes back and the reason is shown. */
export default function ReorderDialog({ title, text, items, onReorder, onClose }: { title: string; text: string; items: readonly ReorderItem[]; onReorder: (orderedIds: number[], movedId: number) => Promise<void>; onClose: () => void }) {
  const [order, setOrder] = useState<number[]>(() => items.map((i) => i.id));
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));
  const byId = new Map(items.map((i) => [i.id, i]));
  // The order as shown: what was chosen, less what has since gone, with anything new at the end, so a refresh while open is never out of step.
  const known = new Set(order);
  const current = [...order.filter((id) => byId.has(id)), ...items.map((i) => i.id).filter((id) => !known.has(id))];

  const onDragEnd = async (event: DragEndEvent) => {
    if (saving || !event.over) return;
    const next = movedOrder(current, Number(event.active.id), Number(event.over.id));
    if (!next) return;
    const before = current;
    setOrder(next);
    setProblem(null);
    setSaving(true);
    try {
      await onReorder(next, Number(event.active.id));
    } catch (error) {
      setOrder(before);
      setProblem(serverReason(error, "Couldn't save the new order. Try again."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open onClose={saving ? undefined : onClose} fullWidth maxWidth="xs">
      <DialogTitle>{title}</DialogTitle>
      <DialogContent dividers>
        <DialogContentText sx={{ mb: 2 }}>{text}</DialogContentText>
        {current.length < 2 ? (
          <Typography variant="body2" color="text.secondary">There is nothing to put in order: it has fewer than two.</Typography>
        ) : (
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={(e) => void onDragEnd(e)}>
            <SortableContext items={current} strategy={verticalListSortingStrategy}>
              <Box role="list" aria-label={title}>
                {current.map((id) => {
                  const item = byId.get(id);
                  return item ? <Row key={id} item={item} disabled={saving} /> : null;
                })}
              </Box>
            </SortableContext>
          </DndContext>
        )}
        {problem && <Alert severity="error" sx={{ mt: 1 }}>{problem}</Alert>}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={saving}>{saving ? "Saving…" : "Done"}</Button>
      </DialogActions>
    </Dialog>
  );
}
