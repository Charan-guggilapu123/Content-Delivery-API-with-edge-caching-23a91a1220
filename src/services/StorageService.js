const { s3Client, bucket, useLocalStorage } = require('../config/storage');
const fs = require('fs');
const path = require('path');

class StorageService {
  /**
   * Upload file to object storage
   */
  static async uploadFile(key, buffer, contentType, metadata = {}) {
    if (useLocalStorage) {
      return this.uploadFileLocal(key, buffer, contentType, metadata);
    }
    return this.uploadFileS3(key, buffer, contentType, metadata);
  }

  static async uploadFileLocal(key, buffer, contentType, metadata = {}) {
    const storageDir = path.join(process.cwd(), 'storage');
    const filePath = path.join(storageDir, key);
    const fileDir = path.dirname(filePath);

    if (!fs.existsSync(fileDir)) {
      fs.mkdirSync(fileDir, { recursive: true });
      console.log('Created directory:', fileDir);
    }

    fs.writeFileSync(filePath, buffer);
    console.log('File saved to local storage:', {
      key,
      path: filePath,
      size: buffer.length,
      contentType
    });
    
    return {
      bucket: 'local',
      key,
      etag: Buffer.from(key).toString('base64').substring(0, 32),
      location: `file://${filePath}`,
    };
  }

  static async uploadFileS3(key, buffer, contentType, metadata = {}) {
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
      console.error('Error uploading file to S3:', error);
      throw error;
    }
  }

  /**
   * Get file from object storage
   */
  static async getFile(key) {
    if (useLocalStorage) {
      return this.getFileLocal(key);
    }
    return this.getFileS3(key);
  }

  static async getFileLocal(key) {
    const filePath = path.join(process.cwd(), 'storage', key);
    
    if (!fs.existsSync(filePath)) {
      console.error('File not found in local storage:', {
        key,
        expectedPath: filePath,
        workingDirectory: process.cwd(),
        exists: false
      });
      throw new Error('File not found: ' + key);
    }

    const buffer = fs.readFileSync(filePath);
    const stats = fs.statSync(filePath);

    return {
      buffer,
      contentType: 'application/octet-stream',
      contentLength: buffer.length,
      etag: Buffer.from(key).toString('base64').substring(0, 32),
      lastModified: stats.mtime,
      metadata: {},
    };
  }

  static async getFileS3(key) {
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
      console.error('Error getting file from S3:', error);
      throw error;
    }
  }

  /**
   * Delete file from object storage
   */
  static async deleteFile(key) {
    if (!key) {
      console.warn('Attempted to delete file with undefined key');
      return true;
    }
    
    if (useLocalStorage) {
      const filePath = path.join(process.cwd(), 'storage', key);
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
      return true;
    }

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
    if (useLocalStorage) {
      const filePath = path.join(process.cwd(), 'storage', key);
      return fs.existsSync(filePath);
    }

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
    if (useLocalStorage) {
      const sourcePath = path.join(process.cwd(), 'storage', sourceKey);
      const destPath = path.join(process.cwd(), 'storage', destinationKey);
      const destDir = path.dirname(destPath);

      if (!fs.existsSync(destDir)) {
        fs.mkdirSync(destDir, { recursive: true });
      }

      fs.copyFileSync(sourcePath, destPath);

      return {
        bucket: 'local',
        key: destinationKey,
        etag: Buffer.from(destinationKey).toString('base64').substring(0, 32),
      };
    }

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
    if (useLocalStorage) {
      return `file://storage/${key}`;
    }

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
    if (useLocalStorage) {
      const storageDir = path.join(process.cwd(), 'storage');
      if (!fs.existsSync(storageDir)) {
        return [];
      }

      const files = [];
      const walkDir = (dir) => {
        const entries = fs.readdirSync(dir);
        entries.forEach(entry => {
          const fullPath = path.join(dir, entry);
          const stat = fs.statSync(fullPath);
          if (stat.isDirectory()) {
            walkDir(fullPath);
          } else {
            files.push({
              Key: path.relative(storageDir, fullPath).replace(/\\/g, '/'),
              Size: stat.size,
              LastModified: stat.mtime,
            });
          }
        });
      };

      walkDir(storageDir);
      return files;
    }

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
