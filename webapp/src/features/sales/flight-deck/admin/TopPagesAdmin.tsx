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
import { Button, Stack } from "@wso2/oxygen-ui";
import { ArrowDownUpIcon, PlusIcon } from "@wso2/oxygen-ui-icons-react";
import { useRoutes } from "../api/useFlightDeckPages";
import { adminPillSx } from "./adminLook";
import PageDialog from "./PageDialog";
import { childrenUnder, HOME_ROUTE_ID } from "./pageAdmin";
import ReorderDialog from "./ReorderDialog";
import { pageOrderPayload } from "./reorder";
import { useUpdatePage } from "./useStructureAdmin";

/** For admins, on the Library: add a main page, or put the main pages of the menu in order. */
export default function TopPagesAdmin({ onDone }: { onDone: (message: string) => void }) {
  const routes = useRoutes();
  const update = useUpdatePage();
  const [dialog, setDialog] = useState<"add" | "order" | null>(null);
  const pages = childrenUnder(routes.data, HOME_ROUTE_ID);
  return (
    <>
      <Stack direction="row" spacing={1} sx={{ flexShrink: 0 }}>
        <Button size="small" variant="outlined" sx={adminPillSx} startIcon={<ArrowDownUpIcon size={14} aria-hidden />} disabled={pages.length < 2} onClick={() => setDialog("order")}>Reorder pages</Button>
        <Button size="small" variant="outlined" sx={adminPillSx} startIcon={<PlusIcon size={14} aria-hidden />} onClick={() => setDialog("add")}>Add page</Button>
      </Stack>
      {dialog === "add" && <PageDialog mode="add" parentId={HOME_ROUTE_ID} tree={routes.data} onClose={() => setDialog(null)} onDone={onDone} />}
      {dialog === "order" && (
        <ReorderDialog
          title="Reorder the menu"
          text="Drag the pages into the order the menu shows them."
          items={[...pages].sort((a, b) => a.routeOrder - b.routeOrder).map((p) => ({ id: p.routeId, label: p.menuItem, note: p.isRouteVisible === true ? undefined : "Hidden" }))}
          onReorder={(ids, movedId) => update.mutateAsync({ routeId: movedId, payload: pageOrderPayload(ids) })}
          onClose={() => setDialog(null)}
        />
      )}
    </>
  );
}
