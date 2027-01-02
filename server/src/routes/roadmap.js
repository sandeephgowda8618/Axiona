const { Router } = require('express');
const { protect } = require('../middleware/auth');
const { getRoadmap, saveRoadmap, markLectures, deleteRoadmap } = require('../controllers/roadmap');

const router = Router();
router.use(protect);
router.get('/', getRoadmap);
router.put('/', saveRoadmap);
router.patch('/lectures', markLectures);
router.delete('/', deleteRoadmap);

module.exports = router;
