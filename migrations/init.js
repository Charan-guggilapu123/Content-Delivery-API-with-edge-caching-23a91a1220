require('dotenv').config();
const { Client } = require('pg');

const client = new Client({
  host: process.env.DB_HOST,
  port: process.env.DB_PORT,
  database: process.env.DB_NAME,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
});

async function initializeDatabase() {
  try {
    await client.connect();
    console.log('Connected to database');

    // Create extensions
    await client.query('CREATE EXTENSION IF NOT EXISTS "uuid-ossp"');

    // Create assets table
    await client.query(`
      CREATE TABLE IF NOT EXISTS assets (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        object_storage_key VARCHAR(255) NOT NULL UNIQUE,
        filename VARCHAR(255) NOT NULL,
        mime_type VARCHAR(100) NOT NULL,
        size_bytes BIGINT NOT NULL,
        etag VARCHAR(255) NOT NULL,
        current_version_id UUID,
        is_private BOOLEAN DEFAULT FALSE,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // Create asset_versions table
    await client.query(`
      CREATE TABLE IF NOT EXISTS asset_versions (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        asset_id UUID NOT NULL REFERENCES assets(id) ON DELETE CASCADE,
        object_storage_key VARCHAR(255) NOT NULL UNIQUE,
        etag VARCHAR(255) NOT NULL,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // Create access_tokens table
    await client.query(`
      CREATE TABLE IF NOT EXISTS access_tokens (
        token VARCHAR(255) PRIMARY KEY,
        asset_id UUID NOT NULL REFERENCES assets(id) ON DELETE CASCADE,
        expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // Create indices
    await client.query('CREATE INDEX IF NOT EXISTS idx_assets_storage_key ON assets(object_storage_key)');
    await client.query('CREATE INDEX IF NOT EXISTS idx_asset_versions_asset_id ON asset_versions(asset_id)');
    await client.query('CREATE INDEX IF NOT EXISTS idx_access_tokens_asset_id ON access_tokens(asset_id)');
    await client.query('CREATE INDEX IF NOT EXISTS idx_access_tokens_expires_at ON access_tokens(expires_at)');

    console.log('Database initialized successfully');
    await client.end();
  } catch (error) {
    console.error('Error initializing database:', error);
    process.exit(1);
  }
}

initializeDatabase();
