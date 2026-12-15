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

import { Navigate } from "react-router";
import { SALES_ADMIN_EDITOR_PATH } from "./adminPaths";

/** The Admin row's address: Flight Deck's admin screens sit beneath it, and the editor comes first. */
export default function AdminLanding() {
  return <Navigate to={SALES_ADMIN_EDITOR_PATH} replace />;
}
