require('dotenv').config();
const fs = require('fs');
const path = require('path');

// Setup test environment
beforeAll(async () => {
  console.log('Setting up test environment...');
  
  // Create storage directory for test files
  const storageDir = path.join(process.cwd(), 'storage');
  if (!fs.existsSync(storageDir)) {
    fs.mkdirSync(storageDir, { recursive: true });
    console.log('Created storage directory:', storageDir);
  }
  
  // Create fixtures directory
  const fixturesDir = path.join(__dirname, 'fixtures');
  if (!fs.existsSync(fixturesDir)) {
    fs.mkdirSync(fixturesDir, { recursive: true });
    console.log('Created fixtures directory:', fixturesDir);
  }
});

afterAll(async () => {
  console.log('Cleaning up test environment...');
  // Storage files will be cleaned up naturally or left for inspection
});
