/**
 * Validate strong ETag from request header
 */
function validateETag(req, res, next) {
  if (req.headers['if-none-match']) {
    req.clientETags = req.headers['if-none-match']
      .split(',')
      .map(tag => tag.trim().replace(/^W\//, ''));
  }
  next();
}

/**
 * Verify CDN origin (prevent direct access)
 */
function verifyOrigin(req, res, next) {
  const originPassword = req.headers['x-origin-shield'];
  
  if (process.env.ORIGIN_SHIELD_PASSWORD && originPassword !== process.env.ORIGIN_SHIELD_PASSWORD) {
    console.warn('Unauthorized origin access attempt');
    return res.status(403).json({ error: 'Forbidden' });
  }
  
  next();
}

module.exports = {
  validateETag,
  verifyOrigin,
};
