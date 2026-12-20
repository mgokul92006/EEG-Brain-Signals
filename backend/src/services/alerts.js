const webpush = require('web-push');
const config = require('../config');
const { getPool } = require('../db');
const { deviceNegativeConsecutive, alertCooldownStore } = require('../state');

let vapidConfigured = false;
if (config.VAPID_PRIVATE_KEY && config.VAPID_PUBLIC_KEY) {
  try {
    webpush.setVapidDetails(
      config.VAPID_CLAIMS_EMAIL,
      config.VAPID_PUBLIC_KEY,
      config.VAPID_PRIVATE_KEY
    );
    vapidConfigured = true;
  } catch (err) {
    console.warn('[WARN] VAPID configuration invalid:', err.message);
  }
}

async function sendPushNotification(guardianId, title, body, url) {
  const pool = getPool();
  if (!vapidConfigured || !pool) return;

  try {
    const [subscriptions] = await pool.query(
      'SELECT endpoint, p256dh, auth_key FROM push_subscriptions WHERE guardian_id = ?',
      [guardianId]
    );
    for (const sub of subscriptions) {
      const subscriptionInfo = {
        endpoint: sub.endpoint,
        keys: { p256dh: sub.p256dh, auth: sub.auth_key },
      };
      try {
        await webpush.sendNotification(
          subscriptionInfo,
          JSON.stringify({ title, body, url })
        );
      } catch (err) {
        console.warn(`Push failed for endpoint ${sub.endpoint.slice(0, 50)}...:`, err.message);
        try {
          await pool.query(
            'DELETE FROM push_subscriptions WHERE guardian_id = ? AND endpoint = ?',
            [guardianId, sub.endpoint]
          );
        } catch {
          // ignore cleanup error
        }
      }
    }
  } catch (err) {
    console.error('Push notification error:', err.message);
  }
}

async function processGuardianAlerts(deviceId, deviceOwnerUserId, emotion, confidence) {
  const pool = getPool();
  if (!pool) return;

  const isAbnormal = config.ALERT_ABNORMAL_EMOTIONS.has(emotion);
  const prev = deviceNegativeConsecutive.get(deviceId) || 0;
  const consecutive = isAbnormal ? prev + 1 : 0;
  deviceNegativeConsecutive.set(deviceId, consecutive);

  let alertToCreate = null;
  if (consecutive === 1 && isAbnormal) {
    alertToCreate = {
      type: 'immediate',
      message: `${emotion} state detected. Confidence: ${Math.round(confidence)}%`,
    };
  } else if (consecutive === config.SUSTAINED_THRESHOLD && isAbnormal) {
    alertToCreate = {
      type: 'sustained',
      message: `Sustained ${emotion} state (${config.SUSTAINED_THRESHOLD}+ consecutive readings). Immediate attention may be needed.`,
    };
  }

  if (!alertToCreate) return;

  try {
    const [guardians] = await pool.query(
      `SELECT m.guardian_id, g.full_name
       FROM guardian_user_mapping m
       JOIN guardians g ON m.guardian_id = g.id
       WHERE m.user_id = ?`,
      [deviceOwnerUserId]
    );
    if (!guardians.length) return;

    const nowSec = Date.now() / 1000;
    for (const g of guardians) {
      const key = `${g.guardian_id}:${deviceOwnerUserId}:${alertToCreate.type}`;
      const lastAlertTime = alertCooldownStore.get(key) || 0;
      if (nowSec - lastAlertTime < config.ALERT_COOLDOWN_SECONDS) continue;

      await pool.query(
        `INSERT INTO guardian_alerts
         (guardian_id, user_id, device_id, alert_type, emotion, confidence, message)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          g.guardian_id,
          deviceOwnerUserId,
          deviceId,
          alertToCreate.type,
          emotion,
          confidence,
          alertToCreate.message,
        ]
      );
      alertCooldownStore.set(key, nowSec);

      const pushUrl = `/guardian/dashboard?user_id=${deviceOwnerUserId}&device_id=${deviceId}`;
      sendPushNotification(g.guardian_id, 'NeuroSense Alert', alertToCreate.message, pushUrl).catch(
        () => {}
      );
    }

    for (const [k, ts] of alertCooldownStore.entries()) {
      if (nowSec - ts > config.ALERT_COOLDOWN_SECONDS * 2) {
        alertCooldownStore.delete(k);
      }
    }
  } catch (err) {
    console.error('Failed to process guardian alerts:', err.message);
  }
}

module.exports = {
  processGuardianAlerts,
};
