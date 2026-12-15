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
import { TextField } from "@wso2/oxygen-ui";

/** The search box above a request list. */
export default function ListSearch({
  value,
  placeholder,
  onChange,
  inline,
}: {
  value: string;
  placeholder: string;
  onChange: (value: string) => void;
  /** Sits in a row with other controls, which set the space below. */
  inline?: boolean;
}) {
  return (
    <TextField
      size="small"
      label="Search"
      placeholder={placeholder}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      slotProps={{ inputLabel: { shrink: true }, htmlInput: { maxLength: 100 } }}
      sx={{ mb: inline ? 0 : 2, width: { xs: "100%", sm: 360 } }}
    />
  );
}
