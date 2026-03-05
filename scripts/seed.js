require('dotenv').config();
const pool = require('../src/config/database');

async function seed() {
  try {
    console.log('Seeding database...');

    // Get count of existing assets
    const result = await pool.query('SELECT COUNT(*) as count FROM assets');
    const assetCount = parseInt(result.rows[0].count, 10);

    console.log(`Database contains ${assetCount} assets`);
    console.log('Database is ready!');

    await pool.end();
  } catch (error) {
    console.error('Error seeding database:', error);
    process.exit(1);
  }
}

seed();
