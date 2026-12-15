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


import { describe, expect, it } from 'vitest';
import { COUNTRY_CENTROIDS } from './topLineCountryCentroids';
import { ATLAS_COUNTRY_NAMES } from './topLineAtlasNames';
import { resolveCountryName } from './topLineCountryNames';
import { resolveCountryPoint } from './topLineCountryPoint';

// The ISO short names and informal spellings a CRM is likely to hold. Every one
// has to land somewhere, or a country's ARR falls off the map.
const CRM_NAMES = [
  'United States', 'United States of America', 'USA', 'US', 'United Kingdom', 'UK', 'Great Britain',
  'Germany', 'France', 'Netherlands', 'Holland', 'Belgium', 'Spain', 'Portugal', 'Italy',
  'Switzerland', 'Austria', 'Sweden', 'Norway', 'Denmark', 'Finland', 'Iceland', 'Ireland',
  'Poland', 'Czech Republic', 'Czechia', 'Slovakia', 'Hungary', 'Romania', 'Bulgaria', 'Greece',
  'Turkey', 'Türkiye', 'Russia', 'Russian Federation', 'Ukraine', 'Belarus', 'Estonia', 'Latvia',
  'Lithuania', 'Croatia', 'Slovenia', 'Serbia', 'Bosnia and Herzegovina', 'North Macedonia',
  'Albania', 'Montenegro', 'Kosovo', 'Moldova', 'Luxembourg', 'Malta', 'Cyprus', 'Monaco',
  'Liechtenstein', 'Andorra', 'Canada', 'Mexico', 'Brazil', 'Argentina', 'Chile', 'Colombia',
  'Peru', 'Venezuela', 'Ecuador', 'Bolivia', 'Paraguay', 'Uruguay', 'Costa Rica', 'Panama',
  'Guatemala', 'Honduras', 'El Salvador', 'Nicaragua', 'Dominican Republic', 'Puerto Rico',
  'Jamaica', 'Trinidad and Tobago', 'Barbados', 'Bahamas', 'Cuba', 'Haiti', 'Australia',
  'New Zealand', 'Japan', 'China', 'Hong Kong', 'Hong Kong SAR', 'Macao', 'Taiwan', 'South Korea',
  'Korea, Republic of', 'Republic of Korea', 'North Korea', 'India', 'Pakistan', 'Bangladesh',
  'Sri Lanka', 'Nepal', 'Bhutan', 'Maldives', 'Singapore', 'Malaysia', 'Indonesia', 'Thailand',
  'Vietnam', 'Viet Nam', 'Philippines', 'Myanmar', 'Burma', 'Cambodia', 'Laos', 'Brunei',
  'Brunei Darussalam', 'Mongolia', 'Kazakhstan', 'Uzbekistan', 'Turkmenistan', 'Kyrgyzstan',
  'Tajikistan', 'Afghanistan', 'Azerbaijan', 'Armenia', 'Georgia', 'United Arab Emirates', 'UAE',
  'Saudi Arabia', 'Qatar', 'Kuwait', 'Bahrain', 'Oman', 'Yemen', 'Jordan', 'Lebanon', 'Israel',
  'Palestine', 'State of Palestine', 'Iraq', 'Iran', 'Syria', 'South Africa', 'Nigeria', 'Kenya',
  'Egypt', 'Morocco', 'Tunisia', 'Algeria', 'Libya', 'Ghana', 'Ethiopia', 'Tanzania', 'Uganda',
  'Rwanda', 'Zambia', 'Zimbabwe', 'Botswana', 'Namibia', 'Mozambique', 'Angola', 'Senegal',
  'Ivory Coast', "Côte d'Ivoire", 'Cameroon', 'Sudan', 'South Sudan',
  'Democratic Republic of the Congo', 'Republic of the Congo', 'Mauritius', 'Madagascar',
  'Malawi', 'Gabon', 'Somalia', 'Eswatini', 'Swaziland', 'Lesotho', 'Cape Verde', 'Cabo Verde',
  'Fiji', 'Papua New Guinea', 'East Timor', 'Timor-Leste'
];

describe('resolveCountryPoint', () => {
  it('places every CRM country name we can expect', () => {
    expect(CRM_NAMES.filter((name) => !resolveCountryName(name))).toEqual([]);
  });

  it('shrugs off case, accents, punctuation, spacing and a leading "the"', () => {
    ['GERMANY', ' germany ', 'the Netherlands', 'Cote d Ivoire', 'Timor Leste'].forEach((name) => {
      expect(resolveCountryName(name)).toBeTruthy();
    });
    expect(resolveCountryName('cote divoire')).toBe(resolveCountryName("Côte d'Ivoire"));
  });

  it('expands the atlas\'s own abbreviations, so written-out names match', () => {
    expect(resolveCountryName('Dominican Republic')).toBe('Dominican Rep.');
    expect(resolveCountryName('Solomon Islands')).toBe('Solomon Is.');
    expect(resolveCountryName('Central African Republic')).toBe('Central African Rep.');
  });

  it('returns a usable [longitude, latitude] on the mainland', () => {
    const [lon, lat] = resolveCountryPoint('United States')!;
    // Kansas, not the mid-Pacific between Alaska and Hawaii.
    expect(lon).toBeGreaterThan(-125);
    expect(lon).toBeLessThan(-66);
    expect(lat).toBeGreaterThan(25);
    expect(lat).toBeLessThan(50);
  });

  it('is null, not a guess, for a name it does not know', () => {
    expect(resolveCountryName('Atlantis')).toBeNull();
    expect(resolveCountryPoint('Atlantis')).toBeNull();
    ['', null, undefined, '   '].forEach((empty) => {
      expect(resolveCountryPoint(empty)).toBeNull();
    });
  });

  it('covers the city-states the shipped 110m outlines drop', () => {
    ['Singapore', 'Hong Kong', 'Malta', 'Bahrain', 'Mauritius'].forEach((name) => {
      expect(resolveCountryPoint(name)).toHaveLength(2);
    });
  });

  it('keeps the name list and the centroid table in step', () => {
    expect([...ATLAS_COUNTRY_NAMES]).toEqual(Object.keys(COUNTRY_CENTROIDS));
  });

  it('holds a frozen table of every 50m atlas country', () => {
    expect(Object.keys(COUNTRY_CENTROIDS)).toHaveLength(241);
    expect(Object.isFrozen(COUNTRY_CENTROIDS)).toBe(true);
  });
});

describe('ampersand country names', () => {
  it.each(['Bosnia & Herzegovina', 'Trinidad & Tobago', 'Antigua & Barbuda', 'St Kitts & Nevis'])(
    'places %s on the map',
    (name) => {
      expect(resolveCountryPoint(name)).not.toBeNull();
    }
  );
});

describe('parenthesised country names', () => {
  it.each(['Myanmar (Burma)', 'Congo (Kinshasa)', 'Congo (Brazzaville)'])('places %s on the map', (name) => {
    expect(resolveCountryPoint(name)).not.toBeNull();
  });
});
