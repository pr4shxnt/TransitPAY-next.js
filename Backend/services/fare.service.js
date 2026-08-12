const path = require("path");
const fareMatrices = require("./data/fare_matrix.json");

// ─── Stop Resolution ──────────────────────────────────────────────────────────

/**
 * Normalise a location name for fuzzy matching against the fare-matrix hubs.
 * Handles common Kathmandu misspellings / variants.
 */
function normalize(s) {
  return s
    .toLowerCase()
    .replace(/sourkhutte/g, "sohrakhutte")
    .replace(/sorakhutte/g, "sohrakhutte")
    .replace(/machapokhari/g, "machhapokhari")
    .replace(/maitighar mandala/g, "maitighar");
}

/**
 * Attempts to resolve a fare-matrix hub name from the reverse-geocode address
 * object returned by LocationIQ.
 *
 * @param {Object}  address       – The `address` field from the geocode response.
 * @param {string} [currentRoute] – If provided, limits the search to this route's hubs.
 * @returns {{ stop: string, route: string, currency: string } | null}
 */
function resolveStopAndRoute(address, currentRoute) {
  const priorityKeys = [
    "monument",
    "amenity",
    "point_of_interest",
    "road",
    "pedestrian",
    "highway",
    "intersection",
    "neighbourhood",
    "suburb",
    "city_district",
    "city",
    "town",
    "village",
  ];

  // Build candidate strings — priority keys first, then the rest.
  const candidates = [];
  for (const key of priorityKeys) {
    if (
      address[key] &&
      typeof address[key] === "string" &&
      address[key].trim().length > 0
    ) {
      candidates.push(address[key]);
    }
  }
  for (const [key, val] of Object.entries(address)) {
    if (
      !priorityKeys.includes(key) &&
      typeof val === "string" &&
      val.trim().length > 0
    ) {
      candidates.push(val);
    }
  }

  // Pass 1: Exact matches (priority)
  for (const candidate of candidates) {
    const normCandidate = normalize(candidate);

    if (currentRoute) {
      const m = fareMatrices.find((m) => m.route === currentRoute);
      if (m) {
        const match = m.hubs.find(
          (hub) => normCandidate === normalize(hub).toLowerCase()
        );
        if (match) return { stop: match, route: m.route, currency: m.currency };
      }
    } else {
      for (const m of fareMatrices) {
        const match = m.hubs.find(
          (hub) => normCandidate === normalize(hub).toLowerCase()
        );
        if (match) return { stop: match, route: m.route, currency: m.currency };
      }
    }
  }

  // Pass 2: Partial (substring) matches
  for (const candidate of candidates) {
    const normCandidate = normalize(candidate);

    if (currentRoute) {
      const m = fareMatrices.find((m) => m.route === currentRoute);
      if (m) {
        const match = m.hubs.find((hub) =>
          normCandidate.includes(normalize(hub).toLowerCase())
        );
        if (match) return { stop: match, route: m.route, currency: m.currency };
      }
    } else {
      for (const m of fareMatrices) {
        const match = m.hubs.find((hub) =>
          normCandidate.includes(normalize(hub).toLowerCase())
        );
        if (match) return { stop: match, route: m.route, currency: m.currency };
      }
    }
  }

  return null;
}

// ─── Fare Calculation ─────────────────────────────────────────────────────────

/**
 * Looks up the fare between two stops on a given route and applies any
 * user-type discount.
 *
 * @param {string} boardingStop
 * @param {string} alightingStop
 * @param {string} userType – e.g. "student", "senior_citizen", "disabled", or "regular"
 * @param {string} routeName
 * @returns {{ fare: number, currency: string } | null}
 */
function calculateFare(boardingStop, alightingStop, userType, routeName) {
  const m = fareMatrices.find((m) => m.route === routeName);
  if (!m) return null;

  const baseFare = m.matrix[boardingStop] && m.matrix[boardingStop][alightingStop];
  if (baseFare === undefined) return null;

  const discountRate = m.discounts[userType] || 0;
  return {
    fare: Math.round(baseFare * (1 - discountRate)),
    currency: m.currency,
  };
}

module.exports = {
  resolveStopAndRoute,
  calculateFare,
  fareMatrices,
};
