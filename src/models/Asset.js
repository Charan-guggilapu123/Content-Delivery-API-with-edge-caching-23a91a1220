const pool = require('../config/database');
const { v4: uuidv4 } = require('uuid');

class AssetModel {
  /**
   * Create a new asset
   */
  static async create(assetData) {
    const id = uuidv4();
    const query = `
      INSERT INTO assets (
        id, object_storage_key, filename, mime_type, size_bytes, etag, is_private
      ) VALUES ($1, $2, $3, $4, $5, $6, $7)
      RETURNING *;
    `;
    
    const values = [
      id,
      assetData.object_storage_key,
      assetData.filename,
      assetData.mime_type,
      assetData.size_bytes,
      assetData.etag,
      assetData.is_private || false,
    ];

    try {
      const result = await pool.query(query, values);
      return result.rows[0];
    } catch (error) {
      console.error('Error creating asset:', error);
      throw error;
    }
  }

  /**
   * Get asset by ID
   */
  static async getById(id) {
    const query = `
      SELECT * FROM assets WHERE id = $1;
    `;
    
    try {
      const result = await pool.query(query, [id]);
      return result.rows[0] || null;
    } catch (error) {
      console.error('Error fetching asset:', error);
      throw error;
    }
  }

  /**
   * Get asset by storage key
   */
  static async getByStorageKey(key) {
    const query = `
      SELECT * FROM assets WHERE object_storage_key = $1;
    `;
    
    try {
      const result = await pool.query(query, [key]);
      return result.rows[0] || null;
    } catch (error) {
      console.error('Error fetching asset by key:', error);
      throw error;
    }
  }

  /**
   * Update asset
   */
  static async update(id, updates) {
    const allowedFields = ['object_storage_key', 'filename', 'mime_type', 'size_bytes', 'etag', 'current_version_id', 'is_private'];
    const updateFields = Object.keys(updates).filter(key => allowedFields.includes(key));
    
    if (updateFields.length === 0) {
      return this.getById(id);
    }

    const setClause = updateFields.map((field, index) => `${field} = $${index + 1}`).join(', ');
    const values = updateFields.map(field => updates[field]);
    values.push(id);

    const query = `
      UPDATE assets 
      SET ${setClause}, updated_at = CURRENT_TIMESTAMP 
      WHERE id = $${updateFields.length + 1}
      RETURNING *;
    `;

    try {
      const result = await pool.query(query, values);
      return result.rows[0] || null;
    } catch (error) {
      console.error('Error updating asset:', error);
      throw error;
    }
  }

  /**
   * Delete asset
   */
  static async delete(id) {
    const query = `DELETE FROM assets WHERE id = $1;`;
    
    try {
      await pool.query(query, [id]);
      return true;
    } catch (error) {
      console.error('Error deleting asset:', error);
      throw error;
    }
  }

  /**
   * List all assets with pagination
   */
  static async list(limit = 20, offset = 0) {
    const query = `
      SELECT * FROM assets 
      ORDER BY created_at DESC 
      LIMIT $1 OFFSET $2;
    `;
    
    try {
      const result = await pool.query(query, [limit, offset]);
      return result.rows;
    } catch (error) {
      console.error('Error listing assets:', error);
      throw error;
    }
  }

  /**
   * Count total assets
   */
  static async count() {
    const query = `SELECT COUNT(*) as count FROM assets;`;
    
    try {
      const result = await pool.query(query);
      return parseInt(result.rows[0].count, 10);
    } catch (error) {
      console.error('Error counting assets:', error);
      throw error;
    }
  }
}

module.exports = AssetModel;
