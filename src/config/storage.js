require('dotenv').config();
const AWS = require('aws-sdk');

const s3Config = {
  accessKeyId: process.env.AWS_ACCESS_KEY_ID,
  secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
  region: process.env.AWS_REGION || 'us-east-1',
};

if (process.env.STORAGE_TYPE === 's3' && process.env.S3_ENDPOINT) {
  s3Config.endpoint = process.env.S3_ENDPOINT;
  s3Config.s3ForcePathStyle = true;
  s3Config.signatureVersion = 'v4';
}

const s3Client = new AWS.S3(s3Config);

module.exports = {
  s3Client,
  bucket: process.env.S3_BUCKET || process.env.MINIO_BUCKET || 'content-delivery-bucket',
  storageType: process.env.STORAGE_TYPE || 's3',
};
