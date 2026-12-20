const express = require('express');
const { getPool } = require('../db');
const {
  deviceEegData,
  deviceTimestamps,
  deviceNegativeConsecutive,
} = require('../state');
const { requireUserSession } = require('../middleware/auth');

const router = express.Router();

router.post('/api/device/register', requireUserSession, async (req, res) => {
  const userId = req.session?.user_id;
  if (!userId) return res.status(400).json({ detail: 'No user_id in session' });

  const deviceId = String(req.body?.device_id || '').trim().toUpperCase();
  const deviceName = String(req.body?.device_name ?? 'My EEG Device').trim();

  if (!deviceId || deviceId.length < 3) {
    return res.status(400).json({ detail: 'Invalid device ID' });
  }
  if (!deviceName || deviceName.length > 100) {
    return res.status(400).json({ detail: 'Device name must be 1-100 characters' });
  }

  const pool = getPool();
  if (!pool) return res.status(503).json({ detail: 'Database not available' });

  try {
    const [existing] = await pool.query('SELECT user_id FROM devices WHERE device_id = ?', [deviceId]);
    if (existing.length > 0) {
      return res.status(409).json({ detail: 'Device is already registered to another user' });
    }

    await pool.query(
      'INSERT INTO devices (device_id, user_id, device_name) VALUES (?, ?, ?)',
      [deviceId, userId, deviceName]
    );
    return res.json({ success: true, device_id: deviceId, device_name: deviceName });
  } catch (err) {
    console.error('Device register error:', err);
    return res.status(500).json({
      detail: 'Database error. Make sure the devices table exists. Run init_db.sql.',
    });
  }
});

router.get('/api/device/list', requireUserSession, async (req, res) => {
  const userId = req.session?.user_id;
  if (!userId) return res.status(400).json({ detail: 'No user_id in session' });

  const pool = getPool();
  if (!pool) return res.status(503).json({ detail: 'Database not available' });

  try {
    const [rows] = await pool.query(
      'SELECT device_id, device_name, is_online, last_seen, created_at FROM devices WHERE user_id = ? ORDER BY created_at DESC',
      [userId]
    );
    const now = Date.now();
    const devices = rows.map((row) => {
      let isOnline = false;
      if (row.last_seen) {
        const seenMs = new Date(row.last_seen).getTime();
        if (!Number.isNaN(seenMs)) {
          isOnline = (now - seenMs) / 1000 < 5;
        }
      }
      return {
        device_id: row.device_id,
        device_name: row.device_name,
        is_online: isOnline,
        last_seen: row.last_seen ? new Date(row.last_seen).toISOString() : null,
        created_at: row.created_at ? new Date(row.created_at).toISOString() : null,
      };
    });
    return res.json({ devices });
  } catch (err) {
    console.error('Device list error:', err);
    return res.json({ devices: [] });
  }
});

router.post('/api/device/rename', requireUserSession, async (req, res) => {
  const userId = req.session?.user_id;
  if (!userId) return res.status(400).json({ detail: 'No user_id in session' });

  const deviceId = String(req.body?.device_id || '').trim();
  const newName = String(req.body?.new_name || '').trim();

  if (!deviceId || !newName) {
    return res.status(400).json({ detail: 'device_id and new_name required' });
  }

  const pool = getPool();
  if (!pool) return res.status(503).json({ detail: 'Database not available' });

  try {
    const [result] = await pool.query(
      'UPDATE devices SET device_name = ? WHERE device_id = ? AND user_id = ?',
      [newName, deviceId, userId]
    );
    if (result.affectedRows === 0) {
      return res.status(404).json({ detail: 'Device not found' });
    }
    return res.json({ success: true, device_id: deviceId, device_name: newName });
  } catch (err) {
    console.error('Device rename error:', err);
    return res.status(500).json({ detail: 'Database error' });
  }
});

router.post('/api/device/unbind', requireUserSession, async (req, res) => {
  const userId = req.session?.user_id;
  if (!userId) return res.status(400).json({ detail: 'No user_id in session' });

  const deviceId = String(req.body?.device_id || '').trim();
  if (!deviceId) return res.status(400).json({ detail: 'device_id required' });

  const pool = getPool();
  if (!pool) return res.status(503).json({ detail: 'Database not available' });

  try {
    const [result] = await pool.query(
      'DELETE FROM devices WHERE device_id = ? AND user_id = ?',
      [deviceId, userId]
    );
    if (result.affectedRows === 0) {
      return res.status(404).json({ detail: 'Device not found' });
    }
    deviceEegData.delete(deviceId);
    deviceTimestamps.delete(deviceId);
    deviceNegativeConsecutive.delete(deviceId);
    return res.json({ success: true });
  } catch (err) {
    console.error('Device unbind error:', err);
    return res.status(500).json({ detail: 'Database error' });
  }
});

module.exports = router;
