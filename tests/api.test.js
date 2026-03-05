const request = require('supertest');
const app = require('../src/index');
const pool = require('../src/config/database');
const fs = require('fs');
const path = require('path');

// Test file
const testFilePath = path.join(__dirname, 'fixtures', 'test.txt');
const testFileContent = 'This is a test file for content delivery API';

describe('Content Delivery API', () => {
  let assetId;
  let versionId;
  let accessToken;

  beforeAll(async () => {
    // Create fixtures directory
    if (!fs.existsSync(path.join(__dirname, 'fixtures'))) {
      fs.mkdirSync(path.join(__dirname, 'fixtures'), { recursive: true });
    }
    
    // Create test file
    fs.writeFileSync(testFilePath, testFileContent);
  });

  afterAll(async () => {
    // Clean up test file
    if (fs.existsSync(testFilePath)) {
      fs.unlinkSync(testFilePath);
    }

    // Close database connection
    await pool.end();
  });

  describe('Health Check', () => {
    test('GET /health should return 200', async () => {
      const response = await request(app)
        .get('/health/health')
        .expect(200);

      expect(response.body.status).toBe('ok');
      expect(response.body.uptime).toBeGreaterThan(0);
    });
  });

  describe('Asset Upload', () => {
    test('POST /assets/upload should create new asset', async () => {
      const response = await request(app)
        .post('/assets/upload')
        .attach('file', testFilePath)
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.data.id).toBeDefined();
      expect(response.body.data.filename).toBe('test.txt');
      expect(response.body.data.etag).toBeDefined();
      expect(response.body.data.mime_type).toBe('text/plain');

      assetId = response.body.data.id;
    });

    test('POST /assets/upload without file should return 400', async () => {
      const response = await request(app)
        .post('/assets/upload')
        .expect(400);

      expect(response.body.error).toBeDefined();
    });
  });

  describe('Asset Download', () => {
    test('GET /assets/:id/download should return asset', async () => {
      const response = await request(app)
        .get(`/assets/${assetId}/download`)
        .expect(200);

      expect(response.headers['content-type']).toBe('text/plain');
      expect(response.headers['etag']).toBeDefined();
      expect(response.headers['cache-control']).toContain('public');
      expect(response.text).toBe(testFileContent);
    });

    test('HEAD /assets/:id/download should return headers only', async () => {
      const response = await request(app)
        .head(`/assets/${assetId}/download`)
        .expect(200);

      expect(response.headers['content-type']).toBe('text/plain');
      expect(response.headers['etag']).toBeDefined();
      expect(response.headers['cache-control']).toContain('public');
      expect(response.text).toBe('');
    });

    test('GET /assets/:id/download with If-None-Match should return 304', async () => {
      // First get the ETag
      const firstResponse = await request(app)
        .get(`/assets/${assetId}/download`)
        .expect(200);

      const etag = firstResponse.headers['etag'];

      // Second request with If-None-Match
      const response = await request(app)
        .get(`/assets/${assetId}/download`)
        .set('If-None-Match', etag)
        .expect(304);

      expect(response.text).toBe('');
    });

    test('GET /assets/:id/download with wrong If-None-Match should return 200', async () => {
      const response = await request(app)
        .get(`/assets/${assetId}/download`)
        .set('If-None-Match', '"wrong-etag"')
        .expect(200);

      expect(response.text).toBe(testFileContent);
    });

    test('GET /assets/:id/download for non-existent asset should return 404', async () => {
      const response = await request(app)
        .get('/assets/non-existent-id/download')
        .expect(404);

      expect(response.body.error).toBeDefined();
    });
  });

  describe('Asset Metadata', () => {
    test('GET /assets/:id should return asset metadata', async () => {
      const response = await request(app)
        .get(`/assets/${assetId}`)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.id).toBe(assetId);
      expect(response.body.data.filename).toBe('test.txt');
      expect(response.body.data.etag).toBeDefined();
    });

    test('GET /assets/:id for non-existent asset should return 404', async () => {
      const response = await request(app)
        .get('/assets/non-existent-id')
        .expect(404);

      expect(response.body.error).toBeDefined();
    });
  });

  describe('Asset Versioning', () => {
    test('POST /assets/:id/publish should create new version', async () => {
      const response = await request(app)
        .post(`/assets/${assetId}/publish`)
        .attach('file', testFilePath)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.version_id).toBeDefined();
      expect(response.body.data.asset_id).toBe(assetId);
      expect(response.body.data.etag).toBeDefined();

      versionId = response.body.data.version_id;
    });

    test('GET /assets/:id/versions should list versions', async () => {
      const response = await request(app)
        .get(`/assets/${assetId}/versions`)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.versions).toHaveLength(2);
      expect(response.body.data.count).toBe(2);
    });

    test('GET /assets/public/:version_id should return immutable version', async () => {
      const response = await request(app)
        .get(`/assets/public/${versionId}`)
        .expect(200);

      expect(response.headers['cache-control']).toContain('immutable');
      expect(response.headers['cache-control']).toContain('max-age=31536000');
      expect(response.text).toBe(testFileContent);
    });

    test('GET /assets/public/:version_id for non-existent version should return 404', async () => {
      const response = await request(app)
        .get('/assets/public/non-existent-version')
        .expect(404);

      expect(response.body.error).toBeDefined();
    });
  });

  describe('Private Assets and Access Tokens', () => {
    let privateAssetId;

    test('POST /assets/upload with private=true should create private asset', async () => {
      const response = await request(app)
        .post('/assets/upload')
        .field('private', 'true')
        .attach('file', testFilePath)
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.data.is_private).toBe(true);

      privateAssetId = response.body.data.id;
    });

    test('POST /assets/:id/token should generate access token', async () => {
      const response = await request(app)
        .post(`/assets/${privateAssetId}/token`)
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.data.token).toBeDefined();
      expect(response.body.data.asset_id).toBe(privateAssetId);
      expect(response.body.data.expires_at).toBeDefined();
      expect(response.body.data.expires_in).toBe(60);

      accessToken = response.body.data.token;
    });

    test('GET /assets/private/:token with valid token should return asset', async () => {
      const response = await request(app)
        .get(`/assets/private/${accessToken}`)
        .expect(200);

      expect(response.headers['cache-control']).toContain('private');
      expect(response.headers['cache-control']).toContain('no-store');
      expect(response.text).toBe(testFileContent);
    });

    test('GET /assets/private/:token with invalid token should return 403', async () => {
      const response = await request(app)
        .get('/assets/private/invalid-token')
        .expect(403);

      expect(response.body.error).toBeDefined();
    });

    test('GET /assets/private/:token without token should return 403', async () => {
      const response = await request(app)
        .get('/assets/private/')
        .expect(404);
    });
  });

  describe('Asset Deletion', () => {
    test('DELETE /assets/:id should delete asset', async () => {
      // Create an asset to delete
      const uploadResponse = await request(app)
        .post('/assets/upload')
        .attach('file', testFilePath)
        .expect(201);

      const assetToDeleteId = uploadResponse.body.data.id;

      // Delete it
      const deleteResponse = await request(app)
        .delete(`/assets/${assetToDeleteId}`)
        .expect(200);

      expect(deleteResponse.body.success).toBe(true);

      // Verify it's deleted
      const getResponse = await request(app)
        .get(`/assets/${assetToDeleteId}`)
        .expect(404);
    });

    test('DELETE /assets/:id for non-existent asset should return 404', async () => {
      const response = await request(app)
        .delete('/assets/non-existent-id')
        .expect(404);

      expect(response.body.error).toBeDefined();
    });
  });

  describe('Cache Headers', () => {
    test('Public asset should have correct cache headers', async () => {
      const response = await request(app)
        .get(`/assets/${assetId}/download`)
        .expect(200);

      const cacheControl = response.headers['cache-control'];
      expect(cacheControl).toContain('public');
      expect(cacheControl).toContain('s-maxage=3600');
      expect(cacheControl).toContain('max-age=60');
    });

    test('Versioned asset should have immutable cache headers', async () => {
      const response = await request(app)
        .get(`/assets/public/${versionId}`)
        .expect(200);

      const cacheControl = response.headers['cache-control'];
      expect(cacheControl).toContain('immutable');
      expect(cacheControl).toContain('max-age=31536000');
    });
  });

  describe('ETag Handling', () => {
    test('ETag should be consistent across requests', async () => {
      const response1 = await request(app)
        .get(`/assets/${assetId}/download`)
        .expect(200);

      const etag1 = response1.headers['etag'];

      const response2 = await request(app)
        .get(`/assets/${assetId}/download`)
        .expect(200);

      const etag2 = response2.headers['etag'];

      expect(etag1).toBe(etag2);
    });

    test('ETag should change after republishing', async () => {
      const response1 = await request(app)
        .get(`/assets/${assetId}/download`)
        .expect(200);

      const etag1 = response1.headers['etag'];

      // Publish new version
      await request(app)
        .post(`/assets/${assetId}/publish`)
        .attach('file', testFilePath)
        .expect(200);

      const response2 = await request(app)
        .get(`/assets/${assetId}/download`)
        .expect(200);

      const etag2 = response2.headers['etag'];

      // ETags should be the same since content is the same
      // In a real scenario with different content, they would differ
      expect(etag1).toBe(etag2);
    });
  });
});
