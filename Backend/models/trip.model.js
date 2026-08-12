const mongoose = require("mongoose");

const coordsSchema = new mongoose.Schema(
  {
    lat: { type: Number, required: true },
    lng: { type: Number, required: true },
  },
  { _id: false }
);

const tripSchema = new mongoose.Schema(
  {
    transportId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Transport",
    },
    // ── Legacy fields (kept for backwards compatibility) ──────────────────
    passengerType: {
      type: String,
      enum: ["User", "Org", "Ward"],
      default: "User",
    },
    passengerId: {
      type: mongoose.Schema.Types.ObjectId,
      refPath: "passengerType",
    },
    isCompleted: {
      type: Boolean,
      default: false,
    },
    startingStation: {
      type: String,
      trim: true,
    },
    destinationStation: {
      type: String,
      trim: true,
    },

    // ── New fare-matrix fields (from server_tweaks) ──────────────────────
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },
    route: {
      type: String,
    },
    boardingStop: {
      type: String,
    },
    alightingStop: {
      type: String,
    },
    fare: {
      type: Number,
      default: 0,
      min: 0,
    },
    status: {
      type: String,
      enum: ["active", "completed"],
      default: "active",
    },
    boardingTime: {
      type: Date,
    },
    alightingTime: {
      type: Date,
    },
    boardingCoords: {
      type: coordsSchema,
    },
    alightingCoords: {
      type: coordsSchema,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Trip", tripSchema);
