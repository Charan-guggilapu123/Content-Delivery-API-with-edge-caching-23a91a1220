const AssetModel = require('../models/Asset');
const AssetVersionModel = require('../models/AssetVersion');
const AccessTokenModel = require('../models/AccessToken');
const StorageService = require('./StorageService');
const CDNService = require('./CDNService');
const { generateETag, generateSecureToken, generateStorageKey } = require('../utils/crypto');

class AssetService {
  /**
   * Upload a new asset
   */
  static async uploadAsset(file, isPrivate = false) {
    try {
      const normalizedMimeType = (file.mimetype || 'application/octet-stream').split(';')[0].trim();

      // Generate storage key
      const storageKey = generateStorageKey(file.originalname);
      
      // Upload file to storage
      const uploadResult = await StorageService.uploadFile(
        storageKey,
        file.buffer,
        normalizedMimeType,
        { cacheControl: isPrivate ? 'private' : 'public' }
      );

      // Generate strong ETag from file content
      const etag = generateETag(file.buffer);

      // Create asset record
      const asset = await AssetModel.create({
        object_storage_key: storageKey,
        filename: file.originalname,
        mime_type: normalizedMimeType,
        size_bytes: file.size,
        etag: etag,
        is_private: isPrivate,
      });

      // Create initial version
      const version = await AssetVersionModel.create(asset.id, {
        object_storage_key: storageKey,
        etag: etag,
      });

      // Update asset with current version
      await AssetModel.update(asset.id, {
        current_version_id: version.id,
      });

      return {
        id: asset.id,
        filename: asset.filename,
        mime_type: normalizedMimeType,
        size_bytes: asset.size_bytes,
        etag: etag,
        is_private: isPrivate,
        created_at: asset.created_at,
      };
    } catch (error) {
      console.error('Error uploading asset:', error);
      throw error;
    }
  }

  /**
   * Download asset
   */
  static async downloadAsset(assetId) {
    try {
      const asset = await AssetModel.getById(assetId);
      if (!asset) {
        return null;
      }

      if (!asset.object_storage_key) {
        console.error('Asset missing object_storage_key:', asset);
        throw new Error('Asset has no storage key');
      }

      const fileData = await StorageService.getFile(asset.object_storage_key);
      
      return {
        asset: {
          id: asset.id,
          filename: asset.filename,
          mime_type: asset.mime_type,
          size_bytes: asset.size_bytes,
          etag: asset.etag,
          is_private: asset.is_private,
          updated_at: asset.updated_at,
        },
        file: fileData,
      };
    } catch (error) {
      console.error('Error downloading asset:', error);
      throw error;
    }
  }

  /**
   * Get asset metadata
   */
  static async getAssetMetadata(assetId) {
    try {
      const asset = await AssetModel.getById(assetId);
      if (!asset) {
        return null;
      }

      return {
        id: asset.id,
        filename: asset.filename,
        mime_type: asset.mime_type,
        size_bytes: asset.size_bytes,
        etag: asset.etag,
        is_private: asset.is_private,
        created_at: asset.created_at,
        updated_at: asset.updated_at,
      };
    } catch (error) {
      console.error('Error getting asset metadata:', error);
      throw error;
    }
  }

  /**
   * Publish new version of asset
   */
  static async publishVersion(assetId, file) {
    try {
      const asset = await AssetModel.getById(assetId);
      if (!asset) {
        throw new Error('Asset not found');
      }

      const normalizedMimeType = (file.mimetype || 'application/octet-stream').split(';')[0].trim();

      // Generate new storage key
      const storageKey = generateStorageKey(file.originalname);
      
      // Upload file to storage
      const uploadResult = await StorageService.uploadFile(
        storageKey,
        file.buffer,
        normalizedMimeType,
        { cacheControl: asset.is_private ? 'private' : 'public' }
      );

      // Generate strong ETag
      const etag = generateETag(file.buffer);

      // Create new version
      const version = await AssetVersionModel.create(assetId, {
        object_storage_key: storageKey,
        etag: etag,
      });

      // Update asset
      const updatedAsset = await AssetModel.update(assetId, {
        object_storage_key: storageKey,
        filename: file.originalname,
        mime_type: normalizedMimeType,
        size_bytes: file.size,
        etag: etag,
        current_version_id: version.id,
      });

      // Trigger CDN cache invalidation for mutable assets
      if (!asset.is_private) {
        const cdnUrl = `${process.env.CDN_DOMAIN || 'https://cdn.example.com'}/assets/${assetId}/download`;
        await CDNService.purgeUrl(cdnUrl);
      }

      return {
        version_id: version.id,
        asset_id: assetId,
        etag: etag,
        created_at: version.created_at,
      };
    } catch (error) {
      console.error('Error publishing version:', error);
      throw error;
    }
  }

  /**
   * Get versioned asset
   */
  static async getVersionedAsset(versionId) {
    try {
      const version = await AssetVersionModel.getById(versionId);
      if (!version) {
        return null;
      }

      const asset = await AssetModel.getById(version.asset_id);
      if (!asset) {
        return null;
      }

      if (!version.object_storage_key) {
        console.error('Version missing object_storage_key:', version);
        throw new Error('Version has no storage key');
      }

      const fileData = await StorageService.getFile(version.object_storage_key);
      
      return {
        version: {
          id: version.id,
          asset_id: version.asset_id,
          etag: version.etag,
          created_at: version.created_at,
        },
        asset: {
          id: asset.id,
          filename: asset.filename,
          mime_type: asset.mime_type,
          size_bytes: asset.size_bytes,
          is_private: asset.is_private,
        },
        file: fileData,
      };
    } catch (error) {
      console.error('Error getting versioned asset:', error);
      throw error;
    }
  }

  /**
   * Create access token for private asset
   */
  static async createAccessToken(assetId) {
    try {
      const asset = await AssetModel.getById(assetId);
      if (!asset) {
        throw new Error('Asset not found');
      }

      const token = generateSecureToken(parseInt(process.env.TOKEN_LENGTH || 32, 10));
      const expiresIn = parseInt(process.env.TOKEN_EXPIRY_MINUTES || 60, 10);
      const expiresAt = new Date(Date.now() + expiresIn * 60 * 1000);

      await AccessTokenModel.create(token, assetId, expiresAt);

      return {
        token,
        asset_id: assetId,
        expires_at: expiresAt,
        expires_in: expiresIn,
      };
    } catch (error) {
      console.error('Error creating access token:', error);
      throw error;
    }
  }

  /**
   * Get private asset with token
   */
  static async getPrivateAsset(token) {
    try {
      const isValid = await AccessTokenModel.isValid(token);
      if (!isValid) {
        return null;
      }

      const assetId = await AccessTokenModel.getAssetId(token);
      if (!assetId) {
        return null;
      }

      const asset = await AssetModel.getById(assetId);
      if (!asset || !asset.is_private) {
        return null;
      }

      const fileData = await StorageService.getFile(asset.object_storage_key);
      
      return {
        asset: {
          id: asset.id,
          filename: asset.filename,
          mime_type: asset.mime_type,
          size_bytes: asset.size_bytes,
          etag: asset.etag,
          is_private: asset.is_private,
          updated_at: asset.updated_at,
        },
        file: fileData,
      };
    } catch (error) {
      console.error('Error getting private asset:', error);
      throw error;
    }
  }

  /**
   * Get asset versions
   */
  static async getAssetVersions(assetId, limit = 50, offset = 0) {
    try {
      const asset = await AssetModel.getById(assetId);
      if (!asset) {
        return null;
      }

      const versions = await AssetVersionModel.getByAssetId(assetId, limit, offset);
      const count = await AssetVersionModel.countByAssetId(assetId);

      return {
        asset_id: assetId,
        versions: versions.map(v => ({
          id: v.id,
          etag: v.etag,
          created_at: v.created_at,
        })),
        count,
        limit,
        offset,
      };
    } catch (error) {
      console.error('Error getting asset versions:', error);
      throw error;
    }
  }

  /**
   * Delete asset
   */
  static async deleteAsset(assetId) {
    try {
      const asset = await AssetModel.getById(assetId);
      if (!asset) {
        return false;
      }

      // Delete from storage if storage key exists
      if (asset.object_storage_key) {
        await StorageService.deleteFile(asset.object_storage_key);
      }

      // Delete all versions
      const versions = await AssetVersionModel.getByAssetId(assetId, 1000, 0);
      for (const version of versions) {
        if (version.object_storage_key && version.object_storage_key !== asset.object_storage_key) {
          await StorageService.deleteFile(version.object_storage_key);
        }
      }

      // Delete all tokens
      const tokens = await AccessTokenModel.getByAssetId(assetId);
      for (const tokenRecord of tokens) {
        await AccessTokenModel.delete(tokenRecord.token);
      }

      // Delete asset
      await AssetModel.delete(assetId);

      return true;
    } catch (error) {
      console.error('Error deleting asset:', error);
      throw error;
    }
  }
}

module.exports = AssetService;
