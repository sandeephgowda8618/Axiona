const { Router } = require('express');
const bcrypt = require('bcryptjs');
const { protect } = require('../middleware/auth');
const { User } = require('../models/User');
const { exportStudyData, deleteStudyData } = require('../services/accountData');

const router = Router();

// Download everything stored about the student
router.get('/export', protect, async (req, res, next) => {
  try {
    const account = await User.findById(req.user._id).select('fullName email createdAt').lean();
    return res.json({ exportedAt: new Date(), account, ...(await exportStudyData(String(req.user._id))) });
  } catch (error) {
    return next(error);
  }
});

// Delete notes, progress, saved files, roadmap and tutor conversations. The account stays.
router.delete('/study-data', protect, async (req, res, next) => {
  try {
    await deleteStudyData(String(req.user._id));
    return res.json({ success: true });
  } catch (error) {
    return next(error);
  }
});

// Delete the account and everything above
router.delete('/', protect, async (req, res, next) => {
  try {
    const user = await User.findById(req.user._id).select('+passwordHash');
    const isOwner = typeof req.body?.password === 'string' && await bcrypt.compare(req.body.password, user.passwordHash);
    if (!isOwner) return res.status(400).json({ error: 'That password is not correct' });
    await deleteStudyData(String(user._id));
    await User.deleteOne({ _id: user._id });
    return res.json({ success: true });
  } catch (error) {
    return next(error);
  }
});

module.exports = router;
