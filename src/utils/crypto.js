const crypto = require('crypto');

/**
 * Generate strong ETag from file content
 * Uses SHA-256 hash of the file content
 */
function generateETag(buffer) {
  const hash = crypto.createHash('sha256').update(buffer).digest('hex');
  return `"${hash}"`;
}

/**
 * Generate secure access token
 */
function generateSecureToken(length = 32) {
  return crypto.randomBytes(length).toString('hex');
}

/**
 * Hash token for storage
 */
function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

/**
 * Generate content key for storage
 */
function generateStorageKey(filename, timestamp = Date.now()) {
  const sanitized = filename.replace(/[^a-z0-9.-]/gi, '_').toLowerCase();
  const random = crypto.randomBytes(8).toString('hex');
  return `assets/${timestamp}/${random}/${sanitized}`;
}

/**
 * Parse ETag header
 */
function parseIfNoneMatch(ifNoneMatch) {
  if (!ifNoneMatch) return null;
  // Handle multiple ETags or weak ETags
  return ifNoneMatch.split(',').map(tag => tag.trim().replace(/^W\//, ''));
}

/**
 * Calculate content hash
 */
function calculateContentHash(buffer) {
  return crypto.createHash('md5').update(buffer).digest('hex');
}

module.exports = {
  generateETag,
  generateSecureToken,
  hashToken,
  generateStorageKey,
  parseIfNoneMatch,
  calculateContentHash,
};
