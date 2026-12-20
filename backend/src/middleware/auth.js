const {
  getSessionData,
  isAuthenticated,
  getClientIp,
  checkRateLimit,
} = require('../state');

function requireUser(req, res, next) {
  const token = req.cookies?.session_token;
  const session = getSessionData(token);
  if (!session || session.account_type !== 'user') {
    return res.status(401).json({ detail: 'Unauthorized' });
  }
  req.session = session;
  return next();
}

function requireGuardian(req, res, next) {
  const token = req.cookies?.session_token_guardian;
  const session = getSessionData(token);
  if (!session || session.account_type !== 'guardian') {
    return res.status(401).json({ detail: 'Unauthorized' });
  }
  req.session = session;
  return next();
}

function requireUserSession(req, res, next) {
  const token = req.cookies?.session_token;
  if (!isAuthenticated(token)) {
    return res.status(401).json({ detail: 'Not authenticated' });
  }
  req.session = getSessionData(token);
  return next();
}

function requireAnySession(req, res, next) {
  const token = req.cookies?.session_token || req.cookies?.session_token_guardian;
  if (!isAuthenticated(token)) {
    return res.status(401).json({ detail: 'Not authenticated' });
  }
  req.session = getSessionData(token);
  return next();
}

function enforceRateLimit(req, res, next) {
  const ip = getClientIp(req);
  if (!checkRateLimit(ip)) {
    return res.status(429).json({ detail: 'Too many requests. Please try again later.' });
  }
  req.clientIp = ip;
  return next();
}

module.exports = {
  requireUser,
  requireGuardian,
  requireUserSession,
  requireAnySession,
  enforceRateLimit,
};
