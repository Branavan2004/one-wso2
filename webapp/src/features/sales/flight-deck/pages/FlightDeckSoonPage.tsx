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

import { Link, useSearchParams } from "react-router";
import { Box, Button, Typography } from "@wso2/oxygen-ui";
import { ArrowLeftIcon } from "@wso2/oxygen-ui-icons-react";
import { Eyebrow } from "../flight/kit";
import BrandBar from "../components/BrandBar";
import { NIGHT_CANVAS_SX } from "../flight/bold";
import { SALES_FLIGHT_DECK_HOME_PATH, soonPageName } from "../flightDeckPaths";
import { withFlightScope } from "../flight/FlightScope";

function FlightDeckSoonPage() {
  const [params] = useSearchParams();
  const name = soonPageName(params.get("page"));
  return (
    <Box sx={{ flex: "1 0 auto", m: -3, p: 3, minWidth: 0, ...NIGHT_CANVAS_SX }}>
      <BrandBar />
      <Box sx={{ maxWidth: 560, mx: "auto", mt: 10, textAlign: "center" }}>
        <Eyebrow>Flight Deck</Eyebrow>
        <Typography component="h1" sx={{ fontSize: { xs: 30, md: 44 }, mt: 1 }}>{name ?? "This page"}</Typography>
        <Typography color="text.secondary" sx={{ mt: 2 }}>
          {name ?? "This page"} is moving into One WSO2 and isn&apos;t here yet.
        </Typography>
        <Button component={Link} to={SALES_FLIGHT_DECK_HOME_PATH} startIcon={<ArrowLeftIcon size={16} />} sx={{ mt: 3 }}>Back to Home</Button>
      </Box>
    </Box>
  );
}

export default withFlightScope(FlightDeckSoonPage);
