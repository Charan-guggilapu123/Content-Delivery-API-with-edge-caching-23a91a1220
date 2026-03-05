const { s3Client, bucket } = require('../config/storage');
const crypto = require('crypto');

class StorageService {
  /**
   * Upload file to object storage
   */
  static async uploadFile(key, buffer, contentType, metadata = {}) {
    const params = {
      Bucket: bucket,
      Key: key,
      Body: buffer,
      ContentType: contentType,
      CacheControl: metadata.cacheControl || 'max-age=3600',
      Metadata: metadata.metadata || {},
    };

    try {
      const result = await s3Client.upload(params).promise();
      return {
        bucket: result.Bucket,
        key: result.Key,
        etag: result.ETag?.replace(/"/g, ''),
        location: result.Location,
      };
    } catch (error) {
      console.error('Error uploading file:', error);
      throw error;
    }
  }

  /**
   * Get file from object storage
   */
  static async getFile(key) {
    const params = {
      Bucket: bucket,
      Key: key,
    };

    try {
      const result = await s3Client.getObject(params).promise();
      return {
        buffer: result.Body,
        contentType: result.ContentType,
        contentLength: result.ContentLength,
        etag: result.ETag?.replace(/"/g, ''),
        lastModified: result.LastModified,
        metadata: result.Metadata,
      };
    } catch (error) {
      console.error('Error getting file:', error);
      throw error;
    }
  }

  /**
   * Delete file from object storage
   */
  static async deleteFile(key) {
    const params = {
      Bucket: bucket,
      Key: key,
    };

    try {
      await s3Client.deleteObject(params).promise();
      return true;
    } catch (error) {
      console.error('Error deleting file:', error);
      throw error;
    }
  }

  /**
   * Check if file exists
   */
  static async fileExists(key) {
    const params = {
      Bucket: bucket,
      Key: key,
    };

    try {
      await s3Client.headObject(params).promise();
      return true;
    } catch (error) {
      if (error.code === 'NotFound') {
        return false;
      }
      throw error;
    }
  }

  /**
   * Copy file in object storage
   */
  static async copyFile(sourceKey, destinationKey, metadata = {}) {
    const params = {
      Bucket: bucket,
      CopySource: `${bucket}/${sourceKey}`,
      Key: destinationKey,
      CacheControl: metadata.cacheControl || 'max-age=3600',
      Metadata: metadata.metadata || {},
      MetadataDirective: 'REPLACE',
    };

    try {
      const result = await s3Client.copyObject(params).promise();
      return {
        bucket: bucket,
        key: destinationKey,
        etag: result.CopyObjectResult.ETag?.replace(/"/g, ''),
      };
    } catch (error) {
      console.error('Error copying file:', error);
      throw error;
    }
  }

  /**
   * Generate signed URL for direct access
   */
  static async getSignedUrl(key, expiresIn = 3600) {
    const params = {
      Bucket: bucket,
      Key: key,
      Expires: expiresIn,
    };

    try {
      const url = s3Client.getSignedUrl('getObject', params);
      return url;
    } catch (error) {
      console.error('Error generating signed URL:', error);
      throw error;
    }
  }

  /**
   * List objects with prefix
   */
  static async listObjects(prefix = '') {
    const params = {
      Bucket: bucket,
      Prefix: prefix,
      MaxKeys: 1000,
    };

    try {
      const result = await s3Client.listObjectsV2(params).promise();
      return result.Contents || [];
    } catch (error) {
      console.error('Error listing objects:', error);
      throw error;
    }
  }
}

module.exports = StorageService;
