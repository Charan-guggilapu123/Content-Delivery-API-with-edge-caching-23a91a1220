require('dotenv').config();
const AWS = require('aws-sdk');
const fs = require('fs');
const path = require('path');

// Determine storage type
const storageType = process.env.STORAGE_TYPE || 's3';
const useLocalStorage = process.env.USE_LOCAL_STORAGE === 'true' || !process.env.S3_ENDPOINT;

let s3Client = null;

if (useLocalStorage) {
  console.log('📁 Using local file storage for development');
  
  // Create storage directory
  const storageDir = path.join(process.cwd(), 'storage');
  if (!fs.existsSync(storageDir)) {
    fs.mkdirSync(storageDir, { recursive: true });
  }
} else {
  // S3/MinIO Configuration
  const s3Config = {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID,
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
    region: process.env.AWS_REGION || 'us-east-1',
  };

  if (process.env.S3_ENDPOINT) {
    s3Config.endpoint = process.env.S3_ENDPOINT;
    s3Config.s3ForcePathStyle = true;
    s3Config.signatureVersion = 'v4';
  }

  s3Client = new AWS.S3(s3Config);
  console.log('☁️ Using AWS S3/MinIO storage');
}

module.exports = {
  s3Client,
  bucket: process.env.S3_BUCKET || process.env.MINIO_BUCKET || 'content-delivery-bucket',
  storageType,
  useLocalStorage,
};
