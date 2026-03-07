const AssetService = require('../services/AssetService');
const { parseIfNoneMatch } = require('../utils/crypto');

class AssetController {
  /**
   * POST /assets/upload
   * Upload a new asset
   */
  static async upload(req, res) {
    try {
      if (!req.file) {
        return res.status(400).json({ error: 'No file provided' });
      }

      const isPrivate = req.body.private === 'true';
      const asset = await AssetService.uploadAsset(req.file, isPrivate);

      res.status(201).json({
        success: true,
        data: asset,
      });
    } catch (error) {
      console.error('Error in upload:', error);
      res.status(500).json({ error: error.message });
    }
  }

  /**
   * GET /assets/:id/download
   * Download asset with conditional request support
   */
  static async download(req, res) {
    try {
      const { id } = req.params;
      
      if (!id || id === 'undefined') {
        return res.status(400).json({ error: 'Invalid asset ID' });
      }
      
      const ifNoneMatch = req.headers['if-none-match'];

      const result = await AssetService.downloadAsset(id);
      if (!result) {
        return res.status(404).json({ error: 'Asset not found' });
      }

      const { asset, file } = result;

      // Handle conditional request
      if (ifNoneMatch) {
        const clientETags = parseIfNoneMatch(ifNoneMatch);
        if (clientETags.includes(asset.etag)) {
          return res.status(304).end();
        }
      }

      // Determine cache control headers
      const cacheControl = asset.is_private
        ? 'private, no-store, no-cache, must-revalidate'
        : 'public, s-maxage=3600, max-age=60';

      // Set headers
      res.set({
        'Content-Type': asset.mime_type,
        'Content-Length': asset.size_bytes,
        'ETag': asset.etag,
        'Last-Modified': new Date(asset.updated_at).toUTCString(),
        'Cache-Control': cacheControl,
      });

      // Send buffer (explicitly override content-type to avoid charset)
      res.setHeader('Content-Type', asset.mime_type);
      res.send(file.buffer);
    } catch (error) {
      console.error('Error in download:', error);
      res.status(500).json({ error: error.message });
    }
  }

  /**
   * HEAD /assets/:id/download
   * Check asset metadata without downloading body
   */
  static async head(req, res) {
    try {
      const { id } = req.params;

      if (!id || id === 'undefined') {
        return res.status(400).end();
      }

      const metadata = await AssetService.getAssetMetadata(id);
      if (!metadata) {
        return res.status(404).end();
      }

      // Determine cache control headers
      const cacheControl = metadata.is_private
        ? 'private, no-store, no-cache, must-revalidate'
        : 'public, s-maxage=3600, max-age=60';

      // Set headers
      res.set({
        'Content-Type': metadata.mime_type,
        'Content-Length': metadata.size_bytes,
        'ETag': metadata.etag,
        'Last-Modified': new Date(metadata.updated_at).toUTCString(),
        'Cache-Control': cacheControl,
      });

      // End without body (explicitly override content-type and send empty body)
      res.setHeader('Content-Type', metadata.mime_type);
      res.send('');
    } catch (error) {
      console.error('Error in head:', error);
      res.status(500).end();
    }
  }

  /**
   * POST /assets/:id/publish
   * Publish new version of asset
   */
  static async publish(req, res) {
    try {
      const { id } = req.params;

      if (!id || id === 'undefined') {
        return res.status(400).json({ error: 'Invalid asset ID' });
      }

      if (!req.file) {
        return res.status(400).json({ error: 'No file provided' });
      }

      const version = await AssetService.publishVersion(id, req.file);
      if (!version) {
        return res.status(404).json({ error: 'Asset not found' });
      }

      res.status(200).json({
        success: true,
        data: version,
      });
    } catch (error) {
      console.error('Error in publish:', error);
      res.status(500).json({ error: error.message });
    }
  }

  /**
   * GET /assets/public/:version_id
   * Get immutable versioned asset
   */
  static async getPublicVersion(req, res) {
    try {
      const { version_id } = req.params;

      if (!version_id || version_id === 'undefined') {
        return res.status(400).json({ error: 'Invalid version ID' });
      }

      const result = await AssetService.getVersionedAsset(version_id);
      if (!result) {
        return res.status(404).json({ error: 'Version not found' });
      }

      const { version, asset, file } = result;

      // Immutable cache headers
      const cacheControl = 'public, max-age=31536000, immutable';

      // Set headers
      res.set({
        'Content-Type': asset.mime_type,
        'Content-Length': asset.size_bytes,
        'ETag': version.etag,
        'Last-Modified': new Date(version.created_at).toUTCString(),
        'Cache-Control': cacheControl,
      });

      res.send(file.buffer);
    } catch (error) {
      console.error('Error in getPublicVersion:', error);
      res.status(500).json({ error: error.message });
    }
  }

  /**
   * POST /assets/:id/token
   * Generate access token for private asset
   */
  static async generateToken(req, res) {
    try {
      const { id } = req.params;

      if (!id || id === 'undefined') {
        return res.status(400).json({ error: 'Invalid asset ID' });
      }

      const token = await AssetService.createAccessToken(id);
      if (!token) {
        return res.status(404).json({ error: 'Asset not found' });
      }

      res.status(201).json({
        success: true,
        data: token,
      });
    } catch (error) {
      console.error('Error in generateToken:', error);
      res.status(500).json({ error: error.message });
    }
  }

  /**
   * GET /assets/private/:token
   * Access private asset with token
   */
  static async getPrivate(req, res) {
    try {
      const { token } = req.params;

      if (!token || token === 'undefined') {
        return res.status(403).json({ error: 'Invalid or expired token' });
      }

      const result = await AssetService.getPrivateAsset(token);
      if (!result) {
        return res.status(403).json({ error: 'Invalid or expired token' });
      }

      const { asset, file } = result;

      // Private cache headers
      const cacheControl = 'private, no-store, no-cache, must-revalidate';

      // Set headers
      res.set({
        'Content-Type': asset.mime_type,
        'Content-Length': asset.size_bytes,
        'ETag': asset.etag,
        'Last-Modified': new Date(asset.updated_at).toUTCString(),
        'Cache-Control': cacheControl,
      });

      res.send(file.buffer);
    } catch (error) {
      console.error('Error in getPrivate:', error);
      res.status(500).json({ error: error.message });
    }
  }

  /**
   * GET /assets/:id/versions
   * Get all versions of an asset
   */
  static async getVersions(req, res) {
    try {
      const { id } = req.params;
      
      if (!id || id === 'undefined') {
        return res.status(400).json({ error: 'Invalid asset ID' });
      }
      
      const limit = parseInt(req.query.limit || 50, 10);
      const offset = parseInt(req.query.offset || 0, 10);

      const result = await AssetService.getAssetVersions(id, limit, offset);
      if (!result) {
        return res.status(404).json({ error: 'Asset not found' });
      }

      res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      console.error('Error in getVersions:', error);
      res.status(500).json({ error: error.message });
    }
  }

  /**
   * DELETE /assets/:id
   * Delete asset
   */
  static async delete(req, res) {
    try {
      const { id } = req.params;

      if (!id || id === 'undefined') {
        return res.status(400).json({ error: 'Invalid asset ID' });
      }

      const deleted = await AssetService.deleteAsset(id);
      if (!deleted) {
        return res.status(404).json({ error: 'Asset not found' });
      }

      res.status(200).json({
        success: true,
        message: 'Asset deleted',
      });
    } catch (error) {
      console.error('Error in delete:', error);
      res.status(500).json({ error: error.message });
    }
  }

  /**
   * GET /assets/:id
   * Get asset metadata
   */
  static async getMetadata(req, res) {
    try {
      const { id } = req.params;

      if (!id || id === 'undefined') {
        return res.status(400).json({ error: 'Invalid asset ID' });
      }

      const metadata = await AssetService.getAssetMetadata(id);
      if (!metadata) {
        return res.status(404).json({ error: 'Asset not found' });
      }

      res.status(200).json({
        success: true,
        data: metadata,
      });
    } catch (error) {
      console.error('Error in getMetadata:', error);
      res.status(500).json({ error: error.message });
    }
  }
}

module.exports = AssetController;
