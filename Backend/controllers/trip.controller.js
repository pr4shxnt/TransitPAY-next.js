const Transport = require("../models/transport.model");
const Trip = require("../models/trip.model");
const Wallet = require("../models/wallet.model");
const User = require("../models/user.model");
const jwt = require("jsonwebtoken");
const { deductMoney } = require("./wallet.controller");
const { createTransaction2 } = require("./transactions.controller");
const { getReadableLocation } = require("../services/geocode.service");
const {
  resolveStopAndRoute,
  calculateFare,
} = require("../services/fare.service");

// ─── GPS-based Tap Handler (fare-matrix logic from server_tweaks) ────────────

/**
 * POST /api/trips/tap
 * Body: { userId, latitude, longitude }
 *
 * Handles both tap-in (no active trip → creates one) and
 * tap-out (active trip exists → calculates fare, deducts, completes).
 *
 * Stop resolution is done via reverse-geocoding the provided coordinates
 * and matching the address against the fare matrix hubs.
 */
exports.handleTap = async (req, res) => {
  try {
    const { userId, latitude, longitude } = req.body;

    // 1. Validate request body
    if (!userId || latitude === undefined || longitude === undefined) {
      return res.status(400).json({
        error: "userId, latitude, and longitude are required.",
      });
    }

    const lat = parseFloat(latitude);
    const lng = parseFloat(longitude);

    if (isNaN(lat) || isNaN(lng)) {
      return res
        .status(400)
        .json({ error: "latitude and longitude must be numbers." });
    }

    // 2. Validate user
    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ error: "User not found." });
    }

    // 3. Reverse geocode to get stop
    const geoData = await getReadableLocation(lat, lng);
    if (!geoData || !geoData.address) {
      return res.status(502).json({
        error: "Could not determine location. Reverse geocoding failed.",
      });
    }

    // 4. Check for an existing active trip for this user
    const activeTrip = await Trip.findOne({ userId, status: "active" });

    const resolved = resolveStopAndRoute(
      geoData.address,
      activeTrip ? activeTrip.route : undefined
    );
    if (!resolved) {
      return res.status(400).json({
        error: `Location "${geoData.display_name}" does not match any known stop${
          activeTrip
            ? ` on active route "${activeTrip.route}"`
            : " on any route"
        }.`,
        resolvedAddress: geoData.address,
      });
    }
    const { stop, route, currency } = resolved;

    // ── TAP-IN ────────────────────────────────────────────────────────────
    if (!activeTrip) {
      const trip = await Trip.create({
        userId,
        route,
        boardingStop: stop,
        status: "active",
        boardingTime: new Date(),
        boardingCoords: { lat, lng },
        // Legacy fields for backwards compatibility
        passengerId: userId,
        passengerType: "User",
        startingStation: stop,
        isCompleted: false,
        fare: 0,
      });

      return res.status(201).json({
        message: "Tap-in successful. Trip started.",
        trip: {
          tripId: trip._id,
          status: trip.status,
          route: trip.route,
          boardingStop: trip.boardingStop,
          boardingTime: trip.boardingTime,
        },
      });
    }

    // ── TAP-OUT ───────────────────────────────────────────────────────────
    const { boardingStop } = activeTrip;
    const alightingStop = stop;

    if (boardingStop === alightingStop) {
      return res.status(400).json({
        error: "Alighting stop is the same as boarding stop.",
        boardingStop,
        alightingStop,
      });
    }

    // Calculate fare using the fare matrix
    const userType = user.userType || "regular";
    const fareResult = calculateFare(
      boardingStop,
      alightingStop,
      userType,
      activeTrip.route
    );
    if (!fareResult) {
      return res.status(400).json({
        error: `No fare defined between "${boardingStop}" and "${alightingStop}" on route "${activeTrip.route}".`,
      });
    }
    const { fare, currency: fareCurrency } = fareResult;

    // Deduct from wallet
    const wallet = await Wallet.findOne({ userId });
    if (!wallet) {
      return res.status(404).json({
        error: "Wallet not found. Please complete KYC verification.",
      });
    }

    try {
      await deductMoney({ amount: fare, walletId: wallet._id });
    } catch (walletErr) {
      return res.status(402).json({ error: walletErr.message });
    }

    // Record transaction
    await createTransaction2({
      type: "Bus Fare",
      amount: fare,
      walletId: wallet._id,
      remarks: `Fare from ${boardingStop} to ${alightingStop} (${activeTrip.route})`,
    });

    // Complete the trip
    const now = new Date();
    activeTrip.alightingStop = alightingStop;
    activeTrip.alightingCoords = { lat, lng };
    activeTrip.fare = fare;
    activeTrip.alightingTime = now;
    activeTrip.status = "completed";
    // Legacy fields
    activeTrip.destinationStation = alightingStop;
    activeTrip.isCompleted = true;
    await activeTrip.save();

    return res.status(200).json({
      message: "Tap-out successful. Trip completed.",
      trip: {
        tripId: activeTrip._id,
        status: activeTrip.status,
        route: activeTrip.route,
        boardingStop: activeTrip.boardingStop,
        alightingStop: activeTrip.alightingStop,
        boardingTime: activeTrip.boardingTime,
        alightingTime: activeTrip.alightingTime,
        fare,
        currency: fareCurrency,
        userType,
      },
    });
  } catch (error) {
    console.error("[handleTap] Unexpected error:", error);
    return res.status(500).json({ error: "Internal server error." });
  }
};

// ─── Legacy Trip Handler (kept for backwards compatibility) ──────────────────

exports.handleTripStatus = async (req, res) => {
  try {
    const { transportId, userId } = req.body;
    const fare = 20;

    // ✅ Ensure wallet exists
    const wallet = await Wallet.findOne({ userId });
    if (!wallet) {
      return res.status(404).json({
        message: "Wallet not found. Please ask user for KYC verification.",
      });
    }

    // ✅ Validate transport
    const bus = await Transport.findById(transportId);
    if (!bus) {
      return res.status(404).json({ message: "Bus not found" });
    }

    // ✅ Check if there's an ACTIVE trip (Tap-Out)
    let activeTrip = await Trip.findOne({
      transportId,
      passengerId: userId,
      isCompleted: false,
    });

    if (activeTrip) {
      // ✅ TAP-OUT — complete existing trip
      const updatedTrip = await Trip.findOneAndUpdate(
        { _id: activeTrip._id },
        {
          $set: {
            isCompleted: true,
            status: "completed",
            destinationStation: "Battisputali",
            fare,
          },
        },
        { new: true }
      );

      const walletId = wallet._id;

      await deductMoney({ amount: fare, walletId });

      await createTransaction2({
        type: "Bus Fare",
        amount: fare,
        walletId,
        remarks: `From ${updatedTrip.startingStation} to ${updatedTrip.destinationStation}`,
      });

      return res.status(200).json({
        message: "Trip completed successfully!",
        trip: updatedTrip,
      });
    }

    // ✅ TAP-IN — create new active trip
    const newTrip = new Trip({
      transportId,
      startingStation: "Maitidevi",
      fare: 0,
      destinationStation: "TBD",
      passengerType: "User",
      passengerId: userId,
      isCompleted: false,
      status: "active",
    });

    await newTrip.save();

    return res.status(200).json({
      message: "User boarded successfully!",
      trip: newTrip,
      bus,
    });
  } catch (error) {
    console.error("Trip Status Error:", error);
    return res.status(500).json({
      message: "Server error",
      error: error.message,
    });
  }
};

// ─── Get Trips ───────────────────────────────────────────────────────────────

exports.getTrips = async (req, res) => {
  try {
    const { userId } = req.params;

    if (!userId) {
      return res.status(400).json({ message: "User ID is required" });
    }

    // Fetch all trips for this user (support both legacy passengerId and new userId)
    const trips = await Trip.find({
      $or: [{ passengerId: userId }, { userId: userId }],
    })
      .populate({ path: "transportId", model: Transport })
      .sort({ createdAt: -1 });

    // Format trips
    const formattedTrips = trips.map((trip) => ({
      from: trip.boardingStop || trip.startingStation || "TBD",
      to: trip.alightingStop || trip.destinationStation || "TBD",
      route: trip.route || null,
      date: trip.createdAt
        ? trip.createdAt.toISOString().split("T")[0]
        : "TBD",
      bus: trip.transportId
        ? `${trip.transportId.transportCompany} ${trip.transportId.vehicleNumber}`
        : "GPS Tap",
      status: trip.status === "completed" || trip.isCompleted
        ? "Completed"
        : "Active",
      fare: `NPR ${(trip.fare || 0).toFixed(2)}`,
      startTime: (trip.boardingTime || trip.createdAt)
        ? (trip.boardingTime || trip.createdAt).toLocaleTimeString("en-IN", {
            hour: "2-digit",
            minute: "2-digit",
            hour12: true,
            timeZone: "Asia/Kathmandu",
          })
        : "TBD",
      endTime:
        trip.alightingTime ||
        (trip.updatedAt && (trip.isCompleted || trip.status === "completed"))
          ? (trip.alightingTime || trip.updatedAt).toLocaleTimeString("en-IN", {
              hour: "2-digit",
              minute: "2-digit",
              hour12: true,
              timeZone: "Asia/Kathmandu",
            })
          : "TBD",
    }));

    return res.status(200).json({ trips: formattedTrips });
  } catch (error) {
    console.error("Get Trips Error:", error);
    return res.status(500).json({
      message: "Server error",
      error: error.message,
    });
  }
};
