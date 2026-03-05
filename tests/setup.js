require('dotenv').config();

// Setup test environment
beforeAll(async () => {
  // Wait for services to be ready
  console.log('Setting up test environment...');
});

afterAll(async () => {
  console.log('Cleaning up test environment...');
});
