const pool = require('../config/database');
const { v4: uuidv4 } = require('uuid');

class AssetVersionModel {
  /**
   * Create a new asset version
   */
  static async create(assetId, versionData) {
    const id = uuidv4();
    const query = `
      INSERT INTO asset_versions (
        id, asset_id, object_storage_key, etag
      ) VALUES ($1, $2, $3, $4)
      RETURNING *;
    `;
    
    const values = [
      id,
      assetId,
      versionData.object_storage_key,
      versionData.etag,
    ];

    try {
      const result = await pool.query(query, values);
      return result.rows[0];
    } catch (error) {
      console.error('Error creating asset version:', error);
      throw error;
    }
  }

  /**
   * Get version by ID
   */
  static async getById(id) {
    const query = `
      SELECT * FROM asset_versions WHERE id = $1;
    `;
    
    try {
      const result = await pool.query(query, [id]);
      return result.rows[0] || null;
    } catch (error) {
      console.error('Error fetching asset version:', error);
      throw error;
    }
  }

  /**
   * Get all versions of an asset
   */
  static async getByAssetId(assetId, limit = 50, offset = 0) {
    const query = `
      SELECT * FROM asset_versions 
      WHERE asset_id = $1 
      ORDER BY created_at DESC 
      LIMIT $2 OFFSET $3;
    `;
    
    try {
      const result = await pool.query(query, [assetId, limit, offset]);
      return result.rows;
    } catch (error) {
      console.error('Error fetching asset versions:', error);
      throw error;
    }
  }

  /**
   * Get latest version of an asset
   */
  static async getLatestByAssetId(assetId) {
    const query = `
      SELECT * FROM asset_versions 
      WHERE asset_id = $1 
      ORDER BY created_at DESC 
      LIMIT 1;
    `;
    
    try {
      const result = await pool.query(query, [assetId]);
      return result.rows[0] || null;
    } catch (error) {
      console.error('Error fetching latest asset version:', error);
      throw error;
    }
  }

  /**
   * Delete a version
   */
  static async delete(id) {
    const query = `DELETE FROM asset_versions WHERE id = $1;`;
    
    try {
      await pool.query(query, [id]);
      return true;
    } catch (error) {
      console.error('Error deleting asset version:', error);
      throw error;
    }
  }

  /**
   * Count versions for an asset
   */
  static async countByAssetId(assetId) {
    const query = `SELECT COUNT(*) as count FROM asset_versions WHERE asset_id = $1;`;
    
    try {
      const result = await pool.query(query, [assetId]);
      return parseInt(result.rows[0].count, 10);
    } catch (error) {
      console.error('Error counting versions:', error);
      throw error;
    }
  }
}

module.exports = AssetVersionModel;
