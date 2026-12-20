const express = require('express');
const config = require('../config');
const { getPool } = require('../db');
const { deviceEegData, deviceTimestamps } = require('../state');
const { requireGuardian, requireUser } = require('../middleware/auth');

const router = express.Router();

router.get('/api/guardian/search_user', requireGuardian, async (req, res) => {
  const userIdQuery = String(req.query.user_id || '').trim();
  if (!userIdQuery) return res.status(400).json({ detail: 'user_id is required' });

  const pool = getPool();
  if (!pool) return res.status(500).json({ detail: 'Database not available' });

  try {
    const [users] = await pool.query(
      'SELECT username, user_id FROM users WHERE user_id = ? OR username = ?',
      [userIdQuery, userIdQuery]
    );
    if (!users.length) return res.status(404).json({ detail: 'User not found' });

    const { username, user_id: matchedUserId } = users[0];
    const guardianId = req.session.account_id;

    const [reqRows] = await pool.query(
      'SELECT status, request_id FROM guardian_requests WHERE guardian_id = ? AND user_id = ?',
      [guardianId, matchedUserId]
    );
    const [mapRows] = await pool.query(
      'SELECT mapping_id FROM guardian_user_mapping WHERE guardian_id = ? AND user_id = ?',
      [guardianId, matchedUserId]
    );

    return res.json({
      username,
      user_id: matchedUserId,
      request_status: reqRows[0]?.status ?? null,
      request_id: reqRows[0]?.request_id ?? null,
      is_connected: mapRows.length > 0,
    });
  } catch (err) {
    console.error('search_user error:', err);
    return res.status(500).json({ detail: 'Database error' });
  }
});

router.get('/api/guardian/connected_users', requireGuardian, async (req, res) => {
  const pool = getPool();
  if (!pool) return res.status(500).json({ detail: 'Database not available' });

  try {
    const [rows] = await pool.query(
      `SELECT m.user_id, u.username, m.created_at
       FROM guardian_user_mapping m
       JOIN users u ON m.user_id = u.user_id
       WHERE m.guardian_id = ?
       ORDER BY m.created_at DESC`,
      [req.session.account_id]
    );
    return res.json(
      rows.map((r) => ({
        user_id: r.user_id,
        username: r.username,
        connected_at: r.created_at ? new Date(r.created_at).toISOString() : null,
      }))
    );
  } catch (err) {
    console.error('connected_users error:', err);
    return res.status(500).json({ detail: 'Database error' });
  }
});

router.get('/api/guardian/user_devices', requireGuardian, async (req, res) => {
  const userId = String(req.query.user_id || '').trim();
  if (!userId) return res.status(400).json({ detail: 'user_id is required' });

  const pool = getPool();
  if (!pool) return res.status(500).json({ detail: 'Database not available' });

  try {
    const [mapping] = await pool.query(
      'SELECT mapping_id FROM guardian_user_mapping WHERE guardian_id = ? AND user_id = ?',
      [req.session.account_id, userId]
    );
    if (!mapping.length) return res.status(403).json({ detail: 'Access denied' });

    const [rows] = await pool.query(
      'SELECT device_id, device_name, is_online, last_seen FROM devices WHERE user_id = ? ORDER BY created_at DESC',
      [userId]
    );
    const now = Date.now();
    return res.json(
      rows.map((r) => {
        let isOnline = false;
        if (r.last_seen) {
          const seenMs = new Date(r.last_seen).getTime();
          if (!Number.isNaN(seenMs)) isOnline = (now - seenMs) / 1000 < 5;
        }
        return {
          device_id: r.device_id,
          device_name: r.device_name,
          is_online: isOnline,
          last_seen: r.last_seen ? new Date(r.last_seen).toISOString() : null,
        };
      })
    );
  } catch (err) {
    console.error('user_devices error:', err);
    return res.status(500).json({ detail: 'Database error' });
  }
});

router.post('/api/guardian/send_request', requireGuardian, async (req, res) => {
  const userId = String(req.body?.user_id || '').trim();
  if (!userId) return res.status(400).json({ detail: 'user_id is required' });

  const pool = getPool();
  if (!pool) return res.status(500).json({ detail: 'Database not available' });

  const guardianId = req.session.account_id;
  try {
    const [users] = await pool.query('SELECT id FROM users WHERE user_id = ?', [userId]);
    if (!users.length) return res.status(404).json({ detail: 'User not found' });

    const [mapping] = await pool.query(
      'SELECT mapping_id FROM guardian_user_mapping WHERE guardian_id = ? AND user_id = ?',
      [guardianId, userId]
    );
    if (mapping.length) {
      return res.status(400).json({ detail: 'Already connected with this user' });
    }

    const [existing] = await pool.query(
      'SELECT request_id, status FROM guardian_requests WHERE guardian_id = ? AND user_id = ?',
      [guardianId, userId]
    );
    if (existing.length) {
      const reqRow = existing[0];
      if (reqRow.status === 'pending') {
        return res.json({ success: true, message: 'Request already pending', request_id: reqRow.request_id });
      }
      if (reqRow.status === 'accepted') {
        return res.json({ success: true, message: 'Already connected', request_id: reqRow.request_id });
      }
      await pool.query("UPDATE guardian_requests SET status = 'pending' WHERE request_id = ?", [
        reqRow.request_id,
      ]);
      return res.json({ success: true, message: 'Connection request re-sent', request_id: reqRow.request_id });
    }

    const [result] = await pool.query(
      "INSERT INTO guardian_requests (guardian_id, user_id, status) VALUES (?, ?, 'pending')",
      [guardianId, userId]
    );
    return res.json({
      success: true,
      message: 'Connection request sent successfully',
      request_id: result.insertId,
    });
  } catch (err) {
    console.error('send_request error:', err);
    return res.status(500).json({ detail: 'Database error' });
  }
});

router.get('/api/user/requests', requireUser, async (req, res) => {
  const pool = getPool();
  if (!pool) return res.status(500).json({ detail: 'Database not available' });

  try {
    const [rows] = await pool.query(
      `SELECT r.request_id, r.status, r.created_at, g.full_name, g.email, g.phone
       FROM guardian_requests r
       JOIN guardians g ON r.guardian_id = g.id
       WHERE r.user_id = ? AND r.status = 'pending'`,
      [req.session.user_id]
    );
    return res.json(
      rows.map((r) => ({
        request_id: r.request_id,
        status: r.status,
        created_at: r.created_at ? new Date(r.created_at).toISOString() : null,
        guardian_name: r.full_name,
        email: r.email,
        phone: r.phone,
      }))
    );
  } catch (err) {
    console.error('user requests error:', err);
    return res.status(500).json({ detail: 'Database error' });
  }
});

router.get('/api/user/connected_guardians', requireUser, async (req, res) => {
  const pool = getPool();
  if (!pool) return res.status(500).json({ detail: 'Database not available' });

  try {
    const [rows] = await pool.query(
      `SELECT m.mapping_id, m.created_at, g.full_name, g.email, g.phone
       FROM guardian_user_mapping m
       JOIN guardians g ON m.guardian_id = g.id
       WHERE m.user_id = ?`,
      [req.session.user_id]
    );
    return res.json(
      rows.map((r) => ({
        mapping_id: r.mapping_id,
        created_at: r.created_at ? new Date(r.created_at).toISOString() : null,
        guardian_name: r.full_name,
        email: r.email,
        phone: r.phone,
      }))
    );
  } catch (err) {
    console.error('connected_guardians error:', err);
    return res.status(500).json({ detail: 'Database error' });
  }
});

router.post('/api/user/accept_request', requireUser, async (req, res) => {
  const requestId = Number(req.body?.request_id);
  if (!requestId) return res.status(400).json({ detail: 'request_id is required' });

  const pool = getPool();
  if (!pool) return res.status(500).json({ detail: 'Database not available' });

  const userId = req.session.user_id;
  try {
    const [rows] = await pool.query(
      'SELECT guardian_id, user_id, status FROM guardian_requests WHERE request_id = ?',
      [requestId]
    );
    if (!rows.length) return res.status(404).json({ detail: 'Request not found' });

    const reqRow = rows[0];
    if (reqRow.user_id !== userId) {
      return res.status(403).json({ detail: 'Forbidden: This request is not for you' });
    }
    if (reqRow.status !== 'pending') {
      return res.json({ success: false, message: `Request already ${reqRow.status}` });
    }

    await pool.query("UPDATE guardian_requests SET status = 'accepted' WHERE request_id = ?", [requestId]);
    await pool.query(
      'INSERT IGNORE INTO guardian_user_mapping (guardian_id, user_id) VALUES (?, ?)',
      [reqRow.guardian_id, userId]
    );
    return res.json({ success: true, message: 'Request accepted and connected' });
  } catch (err) {
    console.error('accept_request error:', err);
    return res.status(500).json({ detail: 'Database error' });
  }
});

router.post('/api/user/reject_request', requireUser, async (req, res) => {
  const requestId = Number(req.body?.request_id);
  if (!requestId) return res.status(400).json({ detail: 'request_id is required' });

  const pool = getPool();
  if (!pool) return res.status(500).json({ detail: 'Database not available' });

  const userId = req.session.user_id;
  try {
    const [rows] = await pool.query(
      'SELECT guardian_id, user_id, status FROM guardian_requests WHERE request_id = ?',
      [requestId]
    );
    if (!rows.length) return res.status(404).json({ detail: 'Request not found' });

    const reqRow = rows[0];
    if (reqRow.user_id !== userId) return res.status(403).json({ detail: 'Forbidden' });
    if (reqRow.status === 'rejected') {
      return res.json({ success: true, message: 'Request already rejected' });
    }

    await pool.query("UPDATE guardian_requests SET status = 'rejected' WHERE request_id = ?", [requestId]);
    await pool.query(
      'DELETE FROM guardian_user_mapping WHERE guardian_id = ? AND user_id = ?',
      [reqRow.guardian_id, userId]
    );
    return res.json({ success: true, message: 'Request rejected' });
  } catch (err) {
    console.error('reject_request error:', err);
    return res.status(500).json({ detail: 'Database error' });
  }
});

router.get('/api/guardian/user_data', requireGuardian, async (req, res) => {
  const userId = String(req.query.user_id || '').trim();
  const rawDeviceId = String(req.query.device_id || '').trim();
  if (!userId) return res.status(400).json({ detail: 'user_id is required' });
  if (!rawDeviceId) return res.status(400).json({ detail: 'device_id is required' });

  const pool = getPool();
  if (!pool) return res.status(500).json({ detail: 'Database not available' });

  try {
    const [mapping] = await pool.query(
      'SELECT mapping_id FROM guardian_user_mapping WHERE guardian_id = ? AND user_id = ?',
      [req.session.account_id, userId]
    );
    if (!mapping.length) {
      return res.status(403).json({ detail: 'Access denied. You are not connected to this user.' });
    }

    const [users] = await pool.query('SELECT username FROM users WHERE user_id = ?', [userId]);
    const username = users[0]?.username || 'Unknown';

    const deviceId = deviceEegData.has(rawDeviceId) ? rawDeviceId : rawDeviceId.toUpperCase();
    const data = deviceEegData.get(deviceId);
    const devTs = deviceTimestamps.get(deviceId) || 0;
    const connected = Date.now() / 1000 - devTs < 5;

    if (data) {
      return res.json({
        username,
        user_id: userId,
        eeg_data: { ...data, connected },
      });
    }

    return res.json({
      username,
      user_id: userId,
      eeg_data: {
        connected: false,
        samples: [],
        features: {},
        emotion: 'unknown',
        confidence: 0,
        quality: { quality: 'bad', std: 0, clipping: 0, noise_50hz: 0, issues: [], score: 0 },
        history: [],
      },
    });
  } catch (err) {
    console.error('user_data error:', err);
    return res.status(500).json({ detail: 'Database error' });
  }
});

router.get('/api/guardian/alerts', requireGuardian, async (req, res) => {
  const pool = getPool();
  if (!pool) return res.status(500).json({ detail: 'Database not available' });

  const guardianId = req.session.account_id;
  const limit = Math.min(Math.max(parseInt(req.query.limit || '20', 10), 1), 50);
  const offset = Math.max(parseInt(req.query.offset || '0', 10), 0);
  const unreadOnly = String(req.query.unread_only || 'false').toLowerCase() === 'true';

  try {
    let whereClause = 'WHERE ga.guardian_id = ?';
    const params = [guardianId];
    if (unreadOnly) whereClause += ' AND ga.is_read = FALSE';

    const [countRows] = await pool.query(
      `SELECT COUNT(*) AS total FROM guardian_alerts ga ${whereClause}`,
      params
    );
    const [rows] = await pool.query(
      `SELECT ga.alert_id, ga.user_id, ga.device_id, ga.alert_type,
              ga.emotion, ga.confidence, ga.message, ga.is_read,
              ga.created_at, u.username
       FROM guardian_alerts ga
       LEFT JOIN users u ON ga.user_id = u.user_id
       ${whereClause}
       ORDER BY ga.created_at DESC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    return res.json({
      alerts: rows.map((r) => ({
        alert_id: r.alert_id,
        user_id: r.user_id,
        device_id: r.device_id,
        alert_type: r.alert_type,
        emotion: r.emotion,
        confidence: r.confidence ? Number(r.confidence) : 0,
        message: r.message,
        is_read: Boolean(r.is_read),
        created_at: r.created_at ? new Date(r.created_at).toISOString() : null,
        username: r.username || 'Unknown',
      })),
      total: countRows[0]?.total || 0,
      limit,
      offset,
    });
  } catch (err) {
    console.error('alerts error:', err);
    return res.status(500).json({ detail: 'Database error' });
  }
});

router.get('/api/guardian/alerts/unread-count', requireGuardian, async (req, res) => {
  const pool = getPool();
  if (!pool) return res.json({ unread_count: 0 });

  try {
    const [rows] = await pool.query(
      'SELECT COUNT(*) AS cnt FROM guardian_alerts WHERE guardian_id = ? AND is_read = FALSE',
      [req.session.account_id]
    );
    return res.json({ unread_count: rows[0]?.cnt || 0 });
  } catch {
    return res.json({ unread_count: 0 });
  }
});

router.post('/api/guardian/alerts/:alert_id/read', requireGuardian, async (req, res) => {
  const alertId = Number(req.params.alert_id);
  const pool = getPool();
  if (!pool) return res.status(500).json({ detail: 'Database not available' });

  try {
    const [result] = await pool.query(
      'UPDATE guardian_alerts SET is_read = TRUE WHERE alert_id = ? AND guardian_id = ?',
      [alertId, req.session.account_id]
    );
    if (result.affectedRows === 0) return res.status(404).json({ detail: 'Alert not found' });
    return res.json({ success: true });
  } catch (err) {
    console.error('mark read error:', err);
    return res.status(500).json({ detail: 'Database error' });
  }
});

router.post('/api/guardian/alerts/read-all', requireGuardian, async (req, res) => {
  const pool = getPool();
  if (!pool) return res.status(500).json({ detail: 'Database not available' });

  try {
    const [result] = await pool.query(
      'UPDATE guardian_alerts SET is_read = TRUE WHERE guardian_id = ? AND is_read = FALSE',
      [req.session.account_id]
    );
    return res.json({ success: true, updated_count: result.affectedRows });
  } catch (err) {
    console.error('read-all error:', err);
    return res.status(500).json({ detail: 'Database error' });
  }
});

router.post('/api/guardian/push/subscribe', requireGuardian, async (req, res) => {
  const { endpoint, p256dh, auth_key: authKey } = req.body || {};
  if (!endpoint || !p256dh || !authKey) {
    return res.status(400).json({ detail: 'Missing push subscription fields' });
  }

  const pool = getPool();
  if (!pool) return res.status(500).json({ detail: 'Database not available' });

  try {
    await pool.query(
      `INSERT INTO push_subscriptions (guardian_id, endpoint, p256dh, auth_key)
       VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE p256dh = VALUES(p256dh), auth_key = VALUES(auth_key)`,
      [req.session.account_id, endpoint, p256dh, authKey]
    );
    return res.json({ success: true });
  } catch (err) {
    console.error('push subscribe error:', err);
    return res.status(500).json({ detail: 'Database error' });
  }
});

router.post('/api/guardian/push/unsubscribe', requireGuardian, async (req, res) => {
  const endpoint = String(req.body?.endpoint || '');
  const pool = getPool();
  if (!pool) return res.status(500).json({ detail: 'Database not available' });

  try {
    if (endpoint) {
      await pool.query(
        'DELETE FROM push_subscriptions WHERE guardian_id = ? AND endpoint = ?',
        [req.session.account_id, endpoint]
      );
    } else {
      await pool.query('DELETE FROM push_subscriptions WHERE guardian_id = ?', [
        req.session.account_id,
      ]);
    }
    return res.json({ success: true });
  } catch (err) {
    console.error('push unsubscribe error:', err);
    return res.status(500).json({ detail: 'Database error' });
  }
});

router.get('/api/guardian/push/vapid-public-key', (req, res) => {
  return res.json({ public_key: config.VAPID_PUBLIC_KEY || '' });
});

module.exports = router;
