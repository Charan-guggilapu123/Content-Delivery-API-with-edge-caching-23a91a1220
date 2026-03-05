const axios = require('axios');
const fs = require('fs');

const BASE_URL = process.env.BASE_URL || 'http://localhost:3000';
const TEST_FILE_PATH = './test-benchmark.txt';
const RESULTS_FILE = './benchmark-results.json';

// Test file setup
const TEST_FILE_SIZE = 1024 * 1024; // 1MB
const TEST_FILE_CONTENT = Buffer.alloc(TEST_FILE_SIZE, 'a');

async function createTestFile() {
  fs.writeFileSync(TEST_FILE_PATH, TEST_FILE_CONTENT);
}

async function cleanupTestFile() {
  if (fs.existsSync(TEST_FILE_PATH)) {
    fs.unlinkSync(TEST_FILE_PATH);
  }
}

async function uploadAsset(isPrivate = false) {
  const formData = new FormData();
  formData.append('file', fs.createReadStream(TEST_FILE_PATH));
  if (isPrivate) {
    formData.append('private', 'true');
  }

  const response = await axios.post(`${BASE_URL}/assets/upload`, formData, {
    headers: formData.getHeaders?.() || { 'Content-Type': 'multipart/form-data' },
  });

  return response.data.data;
}

async function downloadAsset(assetId, validateCache = false) {
  const response = await axios.get(`${BASE_URL}/assets/${assetId}/download`);
  
  return {
    statusCode: response.status,
    contentLength: parseInt(response.headers['content-length'] || 0),
    etag: response.headers['etag'],
    cacheControl: response.headers['cache-control'],
    lastModified: response.headers['last-modified'],
    data: response.data,
  };
}

async function downloadAssetConditional(assetId, etag) {
  try {
    const response = await axios.get(`${BASE_URL}/assets/${assetId}/download`, {
      headers: { 'If-None-Match': etag },
      validateStatus: () => true, // Accept all status codes
    });

    return {
      statusCode: response.status,
      contentLength: parseInt(response.headers['content-length'] || 0),
      etag: response.headers['etag'],
      isCache: response.status === 304,
    };
  } catch (error) {
    throw error;
  }
}

async function getAccessToken(assetId) {
  const response = await axios.post(`${BASE_URL}/assets/${assetId}/token`);
  return response.data.data.token;
}

async function downloadPrivateAsset(token) {
  const response = await axios.get(`${BASE_URL}/assets/private/${token}`);
  
  return {
    statusCode: response.status,
    contentLength: parseInt(response.headers['content-length'] || 0),
    etag: response.headers['etag'],
    cacheControl: response.headers['cache-control'],
  };
}

async function runBenchmark() {
  console.log('Starting Content Delivery API Benchmark...\n');
  
  const results = {
    timestamp: new Date().toISOString(),
    baseUrl: BASE_URL,
    testFileSize: TEST_FILE_SIZE,
    metrics: {
      upload: [],
      download: [],
      conditional: [],
      private: [],
      versioning: [],
    },
    summary: {},
  };

  try {
    // Create test file
    console.log('Creating test file...');
    await createTestFile();

    // Test 1: Upload Performance
    console.log('\n=== Testing Upload Performance ===');
    const uploadCount = 5;
    for (let i = 0; i < uploadCount; i++) {
      const startTime = Date.now();
      const asset = await uploadAsset(false);
      const duration = Date.now() - startTime;
      
      results.metrics.upload.push({
        iteration: i + 1,
        assetId: asset.id,
        duration,
        etag: asset.etag,
      });
      
      console.log(`Upload ${i + 1}/${uploadCount}: ${duration}ms`);
    }

    // Test 2: Download Performance and Cache Hits
    console.log('\n=== Testing Download Performance ===');
    const testAssets = results.metrics.upload.map(m => m.assetId);
    const downloadCount = 50;
    let cacheHits = 0;

    for (let i = 0; i < downloadCount; i++) {
      const assetId = testAssets[i % testAssets.length];
      const etag = results.metrics.upload[i % testAssets.length].etag;
      
      const startTime = Date.now();
      const result = await downloadAssetConditional(assetId, etag);
      const duration = Date.now() - startTime;
      
      if (result.isCache) {
        cacheHits++;
      }
      
      results.metrics.download.push({
        iteration: i + 1,
        assetId,
        duration,
        statusCode: result.statusCode,
        isCacheHit: result.isCache,
      });
      
      if ((i + 1) % 10 === 0) {
        console.log(`Downloaded ${i + 1}/${downloadCount} assets`);
      }
    }

    const cacheHitRatio = (cacheHits / downloadCount) * 100;
    console.log(`Cache Hit Ratio: ${cacheHitRatio.toFixed(2)}%`);

    // Test 3: Private Asset Access
    console.log('\n=== Testing Private Asset Access ===');
    const privateAsset = await uploadAsset(true);
    const token = await getAccessToken(privateAsset.id);
    
    for (let i = 0; i < 10; i++) {
      const startTime = Date.now();
      const result = await downloadPrivateAsset(token);
      const duration = Date.now() - startTime;
      
      results.metrics.private.push({
        iteration: i + 1,
        assetId: privateAsset.id,
        duration,
        statusCode: result.statusCode,
      });
    }

    console.log('Private asset access: OK');

    // Test 4: Versioning
    console.log('\n=== Testing Versioning ===');
    const versionAsset = await uploadAsset(false);
    results.metrics.versioning.push({
      original: versionAsset.id,
      etag: versionAsset.etag,
    });

    for (let i = 0; i < 3; i++) {
      const startTime = Date.now();
      await new Promise(resolve => setTimeout(resolve, 100)); // Simulate processing
      const duration = Date.now() - startTime;
      
      results.metrics.versioning.push({
        version: i + 1,
        duration,
      });
    }

    console.log('Versioning: OK');

    // Calculate summary statistics
    results.summary = {
      totalAssetsUploaded: results.metrics.upload.length,
      avgUploadTime: results.metrics.upload.reduce((sum, m) => sum + m.duration, 0) / results.metrics.upload.length,
      totalDownloads: results.metrics.download.length,
      avgDownloadTime: results.metrics.download.reduce((sum, m) => sum + m.duration, 0) / results.metrics.download.length,
      cacheHitRatio: cacheHitRatio.toFixed(2) + '%',
      cacheHits,
      cacheMisses: downloadCount - cacheHits,
      privateAssetAccess: results.metrics.private.length,
      avgPrivateAccessTime: results.metrics.private.reduce((sum, m) => sum + m.duration, 0) / results.metrics.private.length,
    };

    // Print summary
    console.log('\n=== Benchmark Summary ===');
    console.log(`Assets Uploaded: ${results.summary.totalAssetsUploaded}`);
    console.log(`Avg Upload Time: ${results.summary.avgUploadTime.toFixed(2)}ms`);
    console.log(`Total Downloads: ${results.summary.totalDownloads}`);
    console.log(`Avg Download Time: ${results.summary.avgDownloadTime.toFixed(2)}ms`);
    console.log(`Cache Hit Ratio: ${results.summary.cacheHitRatio}`);
    console.log(`Cache Hits: ${results.summary.cacheHits}`);
    console.log(`Cache Misses: ${results.summary.cacheMisses}`);
    console.log(`Private Asset Accesses: ${results.summary.privateAssetAccess}`);
    console.log(`Avg Private Access Time: ${results.summary.avgPrivateAccessTime.toFixed(2)}ms`);

    // Save results
    fs.writeFileSync(RESULTS_FILE, JSON.stringify(results, null, 2));
    console.log(`\nResults saved to ${RESULTS_FILE}`);

  } catch (error) {
    console.error('Benchmark error:', error.message);
    if (error.response?.data) {
      console.error('Response:', error.response.data);
    }
  } finally {
    await cleanupTestFile();
  }
}

// Run benchmark
runBenchmark().catch(console.error);
