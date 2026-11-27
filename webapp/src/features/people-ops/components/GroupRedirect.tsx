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

// A People Ops group's own address — /people-ops/reports, /master-data,
// /onboarding — opens the group's first page, as the People App's did
// (decided 2026-11-27). Any query is kept, so /master-data?tab=teams opens
// Org Structure on its Teams tab. Replaced, not pushed: Back goes to wherever
// the reader came from, not to an address that only sends them on again.

import { Navigate, useLocation } from "react-router";

export default function GroupRedirect({ to }: { to: string }) {
  const { search, hash } = useLocation();
  return <Navigate to={`${to}${search}${hash}`} replace />;
}
