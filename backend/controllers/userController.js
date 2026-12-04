const User = require('../models/User');
const AIHistory = require('../models/AIHistory');
const Preset = require('../models/Preset');

/**
 * GET /api/users/profile
 */
async function getProfile(req, res) {
  return res.status(200).json({
    user: {
      id: req.user._id,
      name: req.user.name,
      email: req.user.email,
      avatar: req.user.avatar || '',
      customInstructions: req.user.customInstructions || '',
      createdAt: req.user.createdAt,
    },
  });
}

/**
 * PUT /api/users/profile
 */
async function updateProfile(req, res, next) {
  try {
    const { name, email, customInstructions, avatar } = req.body || {};
    const updates = {};

    if (name !== undefined) {
      if (typeof name !== 'string' || name.trim().length < 2 || name.trim().length > 80) {
        return res.status(400).json({ message: 'Name must be between 2 and 80 characters.' });
      }
      updates.name = name.trim();
    }

    if (email !== undefined) {
      if (typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
        return res.status(400).json({ message: 'Please provide a valid email address.' });
      }
      const normalizedEmail = email.trim().toLowerCase();
      const existing = await User.findOne({
        email: normalizedEmail,
        _id: { $ne: req.user._id },
      });
      if (existing) {
        return res.status(409).json({ message: 'Email is already in use by another account.' });
      }
      updates.email = normalizedEmail;
    }

    if (customInstructions !== undefined) {
      if (typeof customInstructions !== 'string' || customInstructions.trim().length > 500) {
        return res.status(400).json({ message: 'Custom instructions must be at most 500 characters.' });
      }
      updates.customInstructions = customInstructions.trim();
    }

    if (avatar !== undefined) {
      if (typeof avatar !== 'string' || avatar.length > 350000) {
        return res.status(400).json({ message: 'Profile picture must be under 250KB.' });
      }
      if (avatar !== '' && !/^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(avatar)) {
        return res.status(400).json({ message: 'Invalid profile picture format.' });
      }
      updates.avatar = avatar;
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ message: 'No valid fields provided for update.' });
    }

    const updatedUser = await User.findByIdAndUpdate(
      req.user._id,
      { $set: updates },
      { new: true, runValidators: true }
    ).select('-password');

    return res.status(200).json({
      message: 'Profile updated successfully.',
      user: {
        id: updatedUser._id,
        name: updatedUser.name,
        email: updatedUser.email,
        avatar: updatedUser.avatar || '',
        customInstructions: updatedUser.customInstructions || '',
        createdAt: updatedUser.createdAt,
      },
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * PUT /api/users/password
 */
async function changePassword(req, res, next) {
  try {
    const { currentPassword, newPassword } = req.body || {};

    if (!currentPassword || typeof currentPassword !== 'string') {
      return res.status(400).json({ message: 'Current password is required.' });
    }
    if (!newPassword || typeof newPassword !== 'string' || newPassword.length < 6) {
      return res.status(400).json({ message: 'New password must be at least 6 characters long.' });
    }

    const user = await User.findById(req.user._id).select('+password');
    if (!user || !(await user.comparePassword(currentPassword))) {
      return res.status(401).json({ message: 'Current password is incorrect.' });
    }

    user.password = newPassword;
    user.tokenVersion = (user.tokenVersion || 0) + 1;
    await user.save();

    return res.status(200).json({ message: 'Password updated successfully. Please log in again if needed.' });
  } catch (err) {
    return next(err);
  }
}

/**
 * DELETE /api/users/profile
 * Permanently deletes the authenticated user, their AI history, and their custom presets.
 */
async function deleteProfile(req, res, next) {
  try {
    const { password } = req.body || {};
    if (!password || typeof password !== 'string') {
      return res.status(400).json({ message: 'Password confirmation is required to delete your account.' });
    }

    const user = await User.findById(req.user._id).select('+password');
    if (!user || !(await user.comparePassword(password))) {
      return res.status(401).json({ message: 'Incorrect password. Account deletion canceled.' });
    }

    await Promise.all([
      AIHistory.deleteMany({ userId: req.user._id }),
      Preset.deleteMany({ userId: req.user._id }),
      User.deleteOne({ _id: req.user._id }),
    ]);

    return res.status(200).json({ message: 'Account and all associated data permanently deleted.' });
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/users/sessions
 * Returns recent login activity for the authenticated user.
 */
async function getSessions(req, res) {
  return res.status(200).json({
    loginHistory: req.user.loginHistory || [],
  });
}

/**
 * POST /api/users/logout-all
 * Revokes all active JWTs for the authenticated user across all devices.
 */
async function logoutAllSessions(req, res, next) {
  try {
    await User.findByIdAndUpdate(req.user._id, { $inc: { tokenVersion: 1 } });
    return res.status(200).json({ message: 'Logged out of all devices successfully.' });
  } catch (err) {
    return next(err);
  }
}

module.exports = { getProfile, updateProfile, changePassword, deleteProfile, getSessions, logoutAllSessions };
