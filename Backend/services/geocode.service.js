const axios = require("axios");

const LOCATIONIQ_KEY = "pk.281eede803d0e376d60b37c766a450d5";

/**
 * Reverse-geocodes a lat/lng pair using LocationIQ.
 * Returns the full response data (including `address` and `display_name`),
 * or null if the request fails.
 *
 * @param {number} lat
 * @param {number} lng
 * @returns {Promise<Object|null>}
 */
async function getReadableLocation(lat, lng) {
  try {
    const response = await axios.get(
      `https://us1.locationiq.com/v1/reverse?key=${LOCATIONIQ_KEY}&lat=${lat}&lon=${lng}&format=json&`
    );
    return response.data;
  } catch (error) {
    console.error("[getReadableLocation] Error:", error.message);
    return null;
  }
}

module.exports = { getReadableLocation };
