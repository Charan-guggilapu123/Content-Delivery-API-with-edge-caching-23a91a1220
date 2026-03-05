const pool = require('../config/database');

class AccessTokenModel {
  /**
   * Create a new access token
   */
  static async create(token, assetId, expiresAt) {
    const query = `
      INSERT INTO access_tokens (token, asset_id, expires_at)
      VALUES ($1, $2, $3)
      RETURNING *;
    `;
    
    const values = [token, assetId, expiresAt];

    try {
      const result = await pool.query(query, values);
      return result.rows[0];
    } catch (error) {
      console.error('Error creating access token:', error);
      throw error;
    }
  }

  /**
   * Get token by value
   */
  static async getByToken(token) {
    const query = `
      SELECT * FROM access_tokens WHERE token = $1;
    `;
    
    try {
      const result = await pool.query(query, [token]);
      return result.rows[0] || null;
    } catch (error) {
      console.error('Error fetching access token:', error);
      throw error;
    }
  }

  /**
   * Check if token is valid and not expired
   */
  static async isValid(token) {
    const query = `
      SELECT * FROM access_tokens 
      WHERE token = $1 AND expires_at > CURRENT_TIMESTAMP;
    `;
    
    try {
      const result = await pool.query(query, [token]);
      return result.rows.length > 0;
    } catch (error) {
      console.error('Error validating token:', error);
      throw error;
    }
  }

  /**
   * Get asset ID from token
   */
  static async getAssetId(token) {
    const query = `
      SELECT asset_id FROM access_tokens 
      WHERE token = $1 AND expires_at > CURRENT_TIMESTAMP;
    `;
    
    try {
      const result = await pool.query(query, [token]);
      return result.rows[0]?.asset_id || null;
    } catch (error) {
      console.error('Error getting asset ID from token:', error);
      throw error;
    }
  }

  /**
   * Delete token
   */
  static async delete(token) {
    const query = `DELETE FROM access_tokens WHERE token = $1;`;
    
    try {
      await pool.query(query, [token]);
      return true;
    } catch (error) {
      console.error('Error deleting access token:', error);
      throw error;
    }
  }

  /**
   * Clean up expired tokens
   */
  static async cleanupExpired() {
    const query = `DELETE FROM access_tokens WHERE expires_at <= CURRENT_TIMESTAMP;`;
    
    try {
      const result = await pool.query(query);
      return result.rowCount;
    } catch (error) {
      console.error('Error cleaning up expired tokens:', error);
      throw error;
    }
  }

  /**
   * Get tokens for an asset
   */
  static async getByAssetId(assetId) {
    const query = `
      SELECT * FROM access_tokens 
      WHERE asset_id = $1 
      ORDER BY created_at DESC;
    `;
    
    try {
      const result = await pool.query(query, [assetId]);
      return result.rows;
    } catch (error) {
      console.error('Error fetching tokens for asset:', error);
      throw error;
    }
  }
}

module.exports = AccessTokenModel;
