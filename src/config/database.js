require('dotenv').config();
const { Pool } = require('pg');

// In-memory mock database for local development
class MockDatabase {
  constructor() {
    this.data = {
      assets: [],
      asset_versions: [],
      access_tokens: [],
    };
  }

  async query(text, values = []) {
    try {
      if (text.includes('SELECT COUNT(*)')) {
        const table = this.getTableName(text);
        return { rows: [{ count: this.data[table]?.length || 0 }] };
      }
      
      if (text.includes('SELECT')) {
        const table = this.getTableName(text);
        const whereClause = text.match(/WHERE (.*?)(?:ORDER|LIMIT|$)/i)?.[1];
        let results = this.data[table] || [];
        
        if (whereClause && values.length > 0) {
          results = results.filter(row => this.matchesWhere(row, whereClause, values));
        }
        
        return { rows: results };
      }
      
      if (text.includes('INSERT')) {
        const table = this.getTableName(text);
        const obj = this.extractInsertValues(text, values);
        if (!this.data[table]) this.data[table] = [];
        this.data[table].push(obj);
        return { rows: [obj] };
      }
      
      if (text.includes('UPDATE')) {
        const table = this.getTableName(text);
        const whereClause = text.match(/WHERE (.*?)$/i)?.[1];
        const updates = this.extractUpdateValues(text, values);
        
        if (this.data[table]) {
          this.data[table].forEach((row, idx) => {
            if (!whereClause || this.matchesWhere(row, whereClause, [values[values.length - 1]])) {
              Object.assign(this.data[table][idx], updates);
            }
          });
        }
        
        return { rows: this.data[table] || [] };
      }
      
      if (text.includes('DELETE')) {
        const table = this.getTableName(text);
        const whereClause = text.match(/WHERE (.*?)$/i)?.[1];
        
        if (this.data[table] && whereClause) {
          this.data[table] = this.data[table].filter(row => !this.matchesWhere(row, whereClause, values));
        }
        
        return { rows: [] };
      }
      
      return { rows: [] };
    } catch (error) {
      console.error('Mock DB query error:', error);
      throw error;
    }
  }

  getTableName(text) {
    if (text.includes('asset_versions')) return 'asset_versions';
    if (text.includes('assets')) return 'assets';
    if (text.includes('access_tokens')) return 'access_tokens';
    return null;
  }

  extractInsertValues(text, values) {
    const obj = {};
    const columnMatch = text.match(/\((.*?)\)\s*VALUES/i);
    if (!columnMatch) return obj;
    
    const columns = columnMatch[1]
      .split(',')
      .map(c => c.trim())
      .filter(c => c.length > 0);
    
    columns.forEach((col, i) => {
      obj[col] = values[i];
    });
    
    return obj;
  }

  extractUpdateValues(text, values) {
    const obj = {};
    const setMatch = text.match(/SET (.*?) WHERE/i);
    if (!setMatch) return obj;
    
    const setClauses = setMatch[1].split(',');
    setClauses.forEach((clause, i) => {
      const [col] = clause.trim().split('=');
      obj[col.trim()] = values[i];
    });
    
    return obj;
  }

  matchesWhere(row, whereClause, values) {
    // Simple WHERE matching for common cases
    if (whereClause.includes('id = $1')) return row.id === values[0];
    if (whereClause.includes('id = $')) return row.id === values[0];
    if (whereClause.includes('token = $1')) return row.token === values[0];
    
    return true;
  }

  async end() {
    return Promise.resolve();
  }
}

// Use PostgreSQL if configured, otherwise use mock database
let pool;

if (process.env.USE_POSTGRES === 'true' || process.env.DATABASE_URL) {
  pool = new Pool({
    host: process.env.DB_HOST || 'localhost',
    port: process.env.DB_PORT || 5432,
    database: process.env.DB_NAME,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    max: 20,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 2000,
  });

  pool.on('error', (err) => {
    console.error('Unexpected error on idle client', err);
  });
} else {
  console.log('📦 Using in-memory mock database for local development');
  pool = new MockDatabase();
}

module.exports = pool;
