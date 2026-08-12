const router = require('express').Router();
const { auth } = require('../middlewares/auth.middleware');
const tripController = require('../controllers/trip.controller');

// POST /api/trips/tap
// Body: { userId, latitude, longitude }
// Handles both tap-in (no active trip) and tap-out (active trip exists)
// Uses fare-matrix + reverse geocoding for stop resolution & fare calculation
router.post('/tap', tripController.handleTap);

// Legacy endpoint — uses hardcoded fare
router.post('/', tripController.handleTripStatus);

// GET /api/trips/:userId — returns all trips for a specific user
router.get('/:userId', tripController.getTrips);

module.exports = router;
