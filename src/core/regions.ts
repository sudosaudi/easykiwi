/**
 * Regions, matched against the location text a receiver operator published.
 *
 * This is deliberately simple and literal: we look for a place name inside
 * the receiver's own location string (which usually reads "Assen | Netherlands").
 * We never guess a position from a coordinate, an IP address or a timezone, so
 * we cannot put a receiver in a country its operator did not claim.
 *
 * Two details make the matching honest:
 *
 * 1. **Whole words only.** A plain substring match gets it wrong in both
 *    directions. "romania" contains "oman", so a Romanian receiver used to
 *    be counted as being in the Middle East; "indiana" contains "india", so
 *    a receiver in Indiana was counted as being in Asia. Matching on whole
 *    words removes both.
 * 2. **The longest name wins.** "wales" inside "new south wales" is New
 *    South Wales, in Australia, and not Wales.
 *
 * The place lists carry the names the directory actually uses - including
 * the ones an operator wrote in their own language ("deutschland", "uk",
 * "suomi") and the sub-national names they gave instead of a country
 * ("california", "ontario", "tasmania").
 */

export interface Region {
  id: string;
  label: string;
  /** Words that ask for this region. */
  patterns: RegExp[];
  /** Place names that count as being in this region. */
  places: string[];
}

/** The states of the United States, as operators write them. */
const US_STATES = [
  "alabama", "alaska", "arizona", "arkansas", "california", "colorado",
  "connecticut", "delaware", "florida", "hawaii", "idaho", "illinois",
  "indiana", "iowa", "kansas", "kentucky", "louisiana", "maine", "maryland",
  "massachusetts", "michigan", "minnesota", "mississippi", "missouri",
  "montana", "nebraska", "nevada", "new hampshire", "new jersey",
  "new mexico", "new york", "north carolina", "north dakota", "ohio",
  "oklahoma", "oregon", "pennsylvania", "rhode island", "south carolina",
  "south dakota", "tennessee", "texas", "utah", "vermont", "virginia",
  "washington", "west virginia", "wisconsin", "wyoming", "district of columbia",
];

/** The provinces and territories of Canada. */
const CANADA_PLACES = [
  "alberta", "british columbia", "manitoba", "new brunswick", "newfoundland",
  "nova scotia", "ontario", "prince edward island", "quebec", "saskatchewan",
  "yukon", "northwest territories", "nunavut",
];

/** The states and territories of Australia. */
const AUSTRALIA_PLACES = [
  "new south wales", "queensland", "south australia", "western australia",
  "tasmania", "northern territory", "australian capital territory", "canberra",
];

export const REGIONS: Region[] = [
  {
    id: "europe",
    label: "Europe",
    patterns: [/\beurope\b/, /\beuropean\b/],
    places: [
      "germany", "deutschland", "france", "netherlands", "nederland", "holland",
      "spain", "espana", "españa", "italy", "portugal", "belgium", "belgië",
      "denmark", "danmark", "sweden", "sverige", "norway", "norge", "finland",
      "suomi", "iceland", "ireland", "united kingdom", "uk", "great britain",
      "britain", "england", "scotland", "wales", "austria", "osterreich",
      "österreich", "switzerland", "schweiz", "suisse", "poland", "polska",
      "czech", "czechia", "ceska republika", "slovakia", "hungary",
      "magyarorszag", "magyarország", "romania", "românia", "bulgaria",
      "greece", "croatia", "serbia", "slovenia", "estonia", "latvia",
      "lithuania", "ukraine", "belarus", "moldova", "luxembourg", "cyprus",
      "malta",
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
    places: ["united states", "usa", "u.s.", "u.s.a.", "canada", "mexico", ...US_STATES, ...CANADA_PLACES],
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
      "japan", "china", "korea", "south korea", "north korea", "taiwan",
      "hong kong", "india", "indonesia", "malaysia", "thailand", "vietnam",
      "cambodia", "philippines", "singapore", "israel", "jordan", "lebanon",
      "syria", "iraq", "iran", "saudi arabia", "united arab emirates", "kuwait",
      "qatar", "oman", "yemen", "afghanistan", "pakistan", "bangladesh",
      "sri lanka", "nepal", "mongolia", "kazakhstan", "uzbekistan",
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
    places: [
      "australia", "new zealand", "fiji", "papua new guinea", "samoa", "tonga",
      ...AUSTRALIA_PLACES,
    ],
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

/** Every place name from every region. */
const ALL_PLACES: string[] = [...new Set(REGIONS.flatMap((region) => region.places))];

/** The pattern for a place name, built once and kept. */
const PLACE_PATTERNS = new Map<string, RegExp>();

/**
 * A pattern that matches a place name as a whole word.
 *
 * The look-around is used rather than `\b`, because some of the names end in
 * a full stop ("u.s.") and `\b` would not match them. It also means "uk"
 * cannot match the "uk" inside "Fukuoka".
 */
function placePattern(place: string): RegExp {
  const cached = PLACE_PATTERNS.get(place);
  if (cached) return cached;

  const escaped = place.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, "u");
  PLACE_PATTERNS.set(place, pattern);
  return pattern;
}

/**
 * The place names a location mentions.
 *
 * A name that is part of a longer name is not a match of its own: "wales"
 * inside "new south wales" is New South Wales, in Australia.
 */
export function matchingPlaces(location: string): string[] {
  const text = location.toLowerCase();
  const matched = ALL_PLACES.filter((place) => placePattern(place).test(text));

  return matched.filter(
    (place) =>
      !matched.some(
        (other) => other !== place && other.length > place.length && other.includes(place),
      ),
  );
}

/** Does this receiver's published location mention a place in the region? */
export function matchesRegion(location: string, region: Region | null): boolean {
  if (!region) return true;
  const matched = matchingPlaces(location);
  return matched.some((place) => region.places.includes(place));
}
