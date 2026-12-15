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

import { Navigate, useLocation } from "react-router";
import { Skeleton } from "@wso2/oxygen-ui";
import { useFlightDeckBasis } from "../api/useFlightDeckHome";
import { useRoutes } from "../api/useFlightDeckPages";
import { pagePathFrom } from "../flightDeckPaths";
import { oldPageTarget, oldScreenTarget } from "../util/oldAddresses";
import { findRoute } from "../util/routeTree";

/** Sends a bookmarked or emailed link from before Flight Deck to the same page in Flight Deck; anything else goes to `landing`. */
export default function OldAddressRedirect({ landing }: { landing: string }) {
  const { pathname, search } = useLocation();
  const { configured, subState } = useFlightDeckBasis();
  const routes = useRoutes();

  const screen = configured ? oldScreenTarget(pathname, search) : null;
  if (screen) return <Navigate to={screen} replace />;

  // Whether it names a Flight Deck page is known from the page list: an address that isn't one of them is not ours to move.
  const candidate = configured ? pagePathFrom(pathname) : null;
  // Without knowing who is signed in the page list can't be read, so there is nothing to wait for.
  if (candidate === null || subState.status === "error") return <Navigate to={landing} replace />;
  if (routes.isPending) return <Skeleton variant="rectangular" height={160} aria-label="Opening the link" sx={{ borderRadius: "14px" }} />;
  if (routes.data && findRoute(routes.data, candidate)) return <Navigate to={oldPageTarget(candidate, search)} replace />;
  return <Navigate to={landing} replace />;
}
