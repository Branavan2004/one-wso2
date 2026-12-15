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

import ScrollToTop from "../components/ScrollToTop";
import BrandBar from "../components/BrandBar";
import AdminPageHeader from "../components/AdminPageHeader";
import { NIGHT_CANVAS_SX } from "../flight/bold";
import { useState } from "react";
import { Alert, Box, Button, Skeleton, Snackbar, Tab, Tabs } from "@wso2/oxygen-ui";
import { LayoutDashboardIcon } from "@wso2/oxygen-ui-icons-react";
import AdminScreensNav from "../admin/AdminScreensNav";
import { useFlightDeckBasis } from "../api/useFlightDeckHome";
import AdminLibraryTab from "../admin/AdminLibraryTab";
import PagesAdminTab from "../admin/PagesAdminTab";
import FlightDeckLayoutTab from "../admin/FlightDeckLayoutTab";
import SectionsAdminTab from "../admin/SectionsAdminTab";
import TestimonialsAdminTab from "../admin/TestimonialsAdminTab";
import { useFlightDeckAdminGate } from "../admin/useFlightDeckAdminGate";
import { withFlightScope } from "../flight/FlightScope";

type TabId = "layout" | "content" | "pages" | "sections" | "testimonials";

function FlightDeckAdminPage() {
  const { configured } = useFlightDeckBasis();
  const gate = useFlightDeckAdminGate(true);
  const [message, setMessage] = useState<{ text: string; severity: "success" | "error" } | null>(null);
  const [tab, setTab] = useState<TabId>("layout");

  const notify = (text: string, severity: "success" | "error") => setMessage({ text, severity });

  let body: React.ReactNode;
  if (!configured) {
    body = (
      <Alert severity="info">
        Flight Deck isn&apos;t connected yet. Set <code>ONE_WSO2_SMART_SEARCH_BACKEND_URL</code> in <code>public/config.js</code> and reload.
      </Alert>
    );
  } else if (gate.isResolving) {
    body = <Box aria-busy="true" aria-label="Checking your access"><Skeleton variant="rectangular" height={160} sx={{ borderRadius: "14px" }} /></Box>;
  } else if (gate.isError) {
    body = <Alert severity="warning" action={<Button color="inherit" size="small" onClick={gate.retry}>Retry</Button>}>Couldn&apos;t check your access to this screen.</Alert>;
  } else if (!gate.isAdmin) {
    body = <Alert severity="info">This screen is for Flight Deck admins.</Alert>;
  } else {
    body = (
      <>
        <AdminScreensNav />
        <Tabs value={tab} onChange={(_, v: TabId) => setTab(v)} aria-label="Flight Deck" variant="scrollable" scrollButtons="auto" sx={{ mb: 3, borderBottom: 1, borderColor: "divider" }}>
          <Tab value="layout" label="Flight Deck layout" />
          <Tab value="content" label="Content" />
          <Tab value="pages" label="Pages" />
          <Tab value="sections" label="Sections" />
          <Tab value="testimonials" label="Customer testimonials" />
        </Tabs>
        {tab === "layout" && <FlightDeckLayoutTab onMessage={notify} />}
        {tab === "content" && <AdminLibraryTab onMessage={notify} />}
        {tab === "pages" && <PagesAdminTab onMessage={notify} />}
        {tab === "sections" && <SectionsAdminTab onMessage={notify} />}
        {tab === "testimonials" && <TestimonialsAdminTab onMessage={notify} />}
      </>
    );
  }

  return (
    <Box sx={{ position: "relative", flex: "1 0 auto", m: -3, p: 3, pb: 6, minWidth: 0, overflowX: "clip", ...NIGHT_CANVAS_SX }}>
    <Box sx={{ width: "100%", maxWidth: 1400, mx: "auto" }}>
      <ScrollToTop />
      <BrandBar />
      <AdminPageHeader icon={LayoutDashboardIcon} title="Flight Deck Editor" text="Add and change what Flight Deck shows: its Home layout, contents, pages, sections and customer testimonials." />
      {body}
      <Snackbar open={message !== null} autoHideDuration={5000} onClose={() => setMessage(null)} anchorOrigin={{ vertical: "bottom", horizontal: "center" }}>
        {message ? <Alert severity={message.severity} variant="filled" onClose={() => setMessage(null)}>{message.text}</Alert> : undefined}
      </Snackbar>
    </Box>
    </Box>
  );
}

export default withFlightScope(FlightDeckAdminPage);
