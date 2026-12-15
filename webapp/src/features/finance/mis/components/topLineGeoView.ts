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


import { geoEquirectangular, geoPath, type GeoProjection } from "d3-geo";
import type { Feature, FeatureCollection, Geometry } from "geojson";
import { feature } from "topojson-client";
import type { GeometryCollection, Topology } from "topojson-specification";
import worldTopology from "world-atlas/countries-110m.json";
import { GLOBAL_REGION } from "./topLineRegionMenus";
import { VIEW_HEIGHT, VIEW_WIDTH, ZOOM_MARGIN, zoomView } from "./topLineGeoBubbles";
import { resolveCountryPoint } from "./topLineCountryPoint";

// The map's geometry: the country outlines and the projection they are drawn
// through. This is the only file that imports the geometry packages, so they travel
// with the map chunk and no other screen loads them.

export interface MapView {
  projection: GeoProjection;
  paths: { name: string; d: string }[];
}

interface CountryProperties {
  name?: string;
}

// Country outlines minus Antarctica. The geometry never changes, only the projection fitted to it does.
const WORLD_FEATURES: FeatureCollection<Geometry, CountryProperties> = (() => {
  const topology = worldTopology as unknown as Topology<{ countries: GeometryCollection<CountryProperties> }>;
  const countries = feature(topology, topology.objects.countries);
  return { ...countries, features: countries.features.filter((country) => country.properties?.name !== "Antarctica") };
})();

const pathsFor = (projection: GeoProjection): MapView["paths"] => {
  const toPath = geoPath(projection);
  return WORLD_FEATURES.features.flatMap((country) => {
    const d = toPath(country);
    return d ? [{ name: country.properties?.name ?? "", d }] : [];
  });
};

/** The whole world fitted to the box, built once. */
const BASEMAP: MapView = (() => {
  const projection = geoEquirectangular().fitSize([VIEW_WIDTH, VIEW_HEIGHT], WORLD_FEATURES);
  return { projection, paths: pathsFor(projection) };
})();

const pointFeature = (coordinates: [number, number]): Feature => ({
  type: "Feature",
  properties: {},
  geometry: { type: "Point", coordinates },
});

/**
 * A projection fitted to wherever a region's countries resolve to, with the same
 * outlines reprojected through it. No country-to-region geography table is needed:
 * countries outside the fitted box fall off the viewBox and are clipped.
 */
function regionMap(points: readonly (readonly [number, number])[]): MapView | null {
  const zoom = zoomView(points);
  if (!zoom) return null;
  const { corners, centreLng } = zoom;
  // Rotated to the box's centre, so a region that straddles the 180° line is fitted as
  // the short arc it is, not as the long way round the world.
  const projection = geoEquirectangular().rotate([-centreLng, 0]).fitExtent(
    [
      [ZOOM_MARGIN, ZOOM_MARGIN],
      [VIEW_WIDTH - ZOOM_MARGIN, VIEW_HEIGHT - ZOOM_MARGIN],
    ],
    { type: "FeatureCollection", features: corners.map(pointFeature) },
  );
  return { projection, paths: pathsFor(projection) };
}

/**
 * The basemap for a Sales Region cut, fitted to the countries of every period given.
 * Compute it once and pass it to each map, so side-by-side maps share one zoom and a
 * bubble sits in the same place in both.
 */
export function buildMapView(
  region: string,
  countryLists: readonly (readonly { country: string; arr: number }[])[],
): MapView {
  if (!region || region === GLOBAL_REGION) return BASEMAP;
  const points = countryLists
    .flat()
    .filter((entry) => entry.arr > 0)
    .map((entry) => resolveCountryPoint(entry.country))
    .filter((point): point is readonly [number, number] => point !== null);
  return regionMap(points) ?? BASEMAP;
}
