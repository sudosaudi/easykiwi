/**
 * Regions, matched against the location text a receiver operator published.
 *
 * This is deliberately simple and literal: we look for a place name inside
 * the receiver's own location string (which usually reads "Assen | Netherlands").
 * We never guess a position from a coordinate, an IP address or a timezone, so
 * we cannot put a receiver in a country its operator did not claim.
 */

export interface Region {
  id: string;
  label: string;
  /** Words that ask for this region. */
  patterns: RegExp[];
  /** Place names that count as being in this region. */
  places: string[];
}

export const REGIONS: Region[] = [
  {
    id: "europe",
    label: "Europe",
    patterns: [/\beurope\b/, /\beuropean\b/],
    places: [
      "germany", "france", "netherlands", "holland", "spain", "italy", "portugal",
      "belgium", "denmark", "sweden", "norway", "finland", "iceland", "ireland",
      "united kingdom", "great britain", "britain", "england", "scotland", "wales",
      "austria", "switzerland", "poland", "czech", "slovakia", "hungary", "romania",
      "bulgaria", "greece", "croatia", "serbia", "slovenia", "estonia", "latvia",
      "lithuania", "ukraine", "belarus", "moldova", "luxembourg", "cyprus", "malta",
    ],
  },
  {
    id: "north-america",
    label: "North America",
    patterns: [
      /\bnorth america\b/,
      /\busa\b/,
      /\bu\.s\.a?\b/,
      /\bunited states\b/,
      /\bcanada\b/,
      /\bmexico\b/,
    ],
    places: ["united states", "usa", "u.s.", "u.s.a.", "canada", "mexico"],
  },
  {
    id: "south-america",
    label: "South America",
    patterns: [/\bsouth america\b/, /\blatin america\b/],
    places: [
      "argentina", "brazil", "chile", "colombia", "peru", "venezuela", "uruguay",
      "paraguay", "bolivia", "ecuador", "guyana", "suriname",
    ],
  },
  {
    id: "asia",
    label: "Asia",
    patterns: [/\basia\b/, /\basian\b/],
    places: [
      "japan", "china", "korea", "south korea", "north korea", "taiwan", "hong kong",
      "india", "indonesia", "malaysia", "thailand", "vietnam", "cambodia", "philippines",
      "singapore", "israel", "jordan", "lebanon", "syria", "iraq", "iran", "saudi arabia",
      "united arab emirates", "kuwait", "qatar", "oman", "yemen", "afghanistan", "pakistan",
      "bangladesh", "sri lanka", "nepal", "mongolia", "kazakhstan", "uzbekistan",
    ],
  },
  {
    id: "africa",
    label: "Africa",
    patterns: [/\bafrica\b/, /\bafrican\b/],
    places: [
      "south africa", "nigeria", "kenya", "egypt", "morocco", "tunisia", "algeria",
      "ghana", "tanzania", "uganda", "zimbabwe", "zambia", "namibia", "botswana",
      "mozambique", "angola", "ethiopia", "senegal", "ivory coast",
    ],
  },
  {
    id: "oceania",
    label: "Oceania",
    patterns: [/\boceania\b/, /\baustralia\b/, /\baustralian\b/, /\bnew zealand\b/, /\bpacific\b/],
    places: ["australia", "new zealand", "fiji", "papua new guinea", "samoa", "tonga"],
  },
  {
    id: "middle-east",
    label: "Middle East",
    patterns: [/\bmiddle east\b/, /\bmideast\b/, /\bnear east\b/],
    places: [
      "israel", "jordan", "lebanon", "syria", "iraq", "iran", "saudi arabia",
      "united arab emirates", "kuwait", "qatar", "bahrain", "oman", "yemen",
      "turkey", "turkiye",
    ],
  },
];

/** Does this receiver's published location mention a place in the region? */
export function matchesRegion(location: string, region: Region | null): boolean {
  if (!region) return true;
  const text = location.toLowerCase();
  return region.places.some((place) => text.includes(place));
}
