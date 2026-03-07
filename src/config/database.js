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

  normalizeSql(text) {
    return text.replace(/\s+/g, ' ').trim();
  }

  async query(text, values = []) {
    try {
      const sql = this.normalizeSql(text);

      if (/SELECT\s+NOW\(\)/i.test(sql)) {
        return { rows: [{ now: new Date().toISOString() }] };
      }

      if (/SELECT\s+COUNT\(\*\)/i.test(sql)) {
        const table = this.getTableName(sql);
        const whereClause = this.extractWhereClause(sql);
        let results = this.data[table] || [];

        if (whereClause && values.length > 0) {
          results = results.filter(row => this.matchesWhere(row, whereClause, values));
        }

        return { rows: [{ count: results.length }] };
      }

      if (/^SELECT\s+/i.test(sql)) {
        const table = this.getTableName(sql);
        const whereClause = this.extractWhereClause(sql);
        let results = [...(this.data[table] || [])];

        if (whereClause && values.length > 0) {
          results = results.filter(row => this.matchesWhere(row, whereClause, values));
        }

        // Handle LIMIT and OFFSET
        const limitMatch = sql.match(/LIMIT\s+\$(\d+)/i);
        const offsetMatch = sql.match(/OFFSET\s+\$(\d+)/i);

        if (limitMatch && offsetMatch) {
          const limitIdx = parseInt(limitMatch[1]) - 1;
          const offsetIdx = parseInt(offsetMatch[1]) - 1;
          const limit = parseInt(values[limitIdx]) || 10;
          const offset = parseInt(values[offsetIdx]) || 0;
          results = results.slice(offset, offset + limit);
        } else if (limitMatch) {
          const limitIdx = parseInt(limitMatch[1]) - 1;
          const limit = parseInt(values[limitIdx]) || 10;
          results = results.slice(0, limit);
        }

        // Handle ORDER BY
        if (/ORDER BY\s+created_at\s+DESC/i.test(sql)) {
          results.sort((a, b) => {
            const dateA = new Date(a.created_at || 0);
            const dateB = new Date(b.created_at || 0);
            return dateB - dateA;
          });
        }

        return { rows: results };
      }

      if (/^INSERT\s+/i.test(sql)) {
        const table = this.getTableName(sql);
        const obj = this.extractInsertValues(sql, values);

        // Add timestamps if not provided
        if (!obj.created_at) {
          obj.created_at = new Date().toISOString();
        }
        if (!obj.updated_at && table === 'assets') {
          obj.updated_at = new Date().toISOString();
        }

        if (!this.data[table]) this.data[table] = [];
        this.data[table].push(obj);

        // Debug log for troubleshooting
        if (process.env.DEBUG === 'true') {
          console.log(`Mock DB INSERT into ${table}:`, obj);
        }

        return { rows: [obj] };
      }

      if (/^UPDATE\s+/i.test(sql)) {
        const table = this.getTableName(sql);
        const whereClause = this.extractWhereClause(sql, ['RETURNING', ';']);
        const updates = this.extractUpdateValues(sql, values);

        // Add updated_at timestamp
        updates.updated_at = new Date().toISOString();

        let updatedRow = null;
        if (this.data[table]) {
          this.data[table].forEach((row, idx) => {
            if (!whereClause || this.matchesWhere(row, whereClause, values)) {
              Object.assign(this.data[table][idx], updates);
              updatedRow = this.data[table][idx];
            }
          });
        }

        return { rows: updatedRow ? [updatedRow] : [] };
      }

      if (/^DELETE\s+/i.test(sql)) {
        const table = this.getTableName(sql);
        const whereClause = this.extractWhereClause(sql, ['RETURNING', ';']);

        if (this.data[table] && whereClause) {
          const previousLength = this.data[table].length;
          this.data[table] = this.data[table].filter(row => !this.matchesWhere(row, whereClause, values));
          return { rows: [], rowCount: previousLength - this.data[table].length };
        }

        return { rows: [], rowCount: 0 };
      }

      return { rows: [] };
    } catch (error) {
      console.error('Mock DB query error:', error);
      throw error;
    }
  }

  extractWhereClause(sql, stopKeywords = ['ORDER BY', 'LIMIT', ';']) {
    const whereMatch = sql.match(/\bWHERE\s+(.+)/i);
    if (!whereMatch) return null;

    let clause = whereMatch[1];
    for (const keyword of stopKeywords) {
      const pattern = new RegExp(`\\s+${keyword}\\b`, 'i');
      const keywordIndex = clause.search(pattern);
      if (keywordIndex >= 0) {
        clause = clause.substring(0, keywordIndex).trim();
      }
    }

    return clause.replace(/;$/, '').trim();
  }

  getTableName(sql) {
    const fromMatch = sql.match(/\bFROM\s+([a-z_]+)/i);
    if (fromMatch) return fromMatch[1];

    const intoMatch = sql.match(/\bINTO\s+([a-z_]+)/i);
    if (intoMatch) return intoMatch[1];

    const updateMatch = sql.match(/\bUPDATE\s+([a-z_]+)/i);
    if (updateMatch) return updateMatch[1];

    return null;
  }

  extractInsertValues(sql, values) {
    const obj = {};
    const columnMatch = sql.match(/INSERT\s+INTO\s+\w+\s*\((.*?)\)\s*VALUES/i);
    if (!columnMatch) {
      console.error('Failed to extract columns from INSERT');
      return obj;
    }

    const columns = columnMatch[1]
      .split(',')
      .map(c => c.trim())
      .filter(c => c.length > 0);

    // Map each column to its corresponding value
    columns.forEach((col, i) => {
      if (i < values.length) {
        obj[col] = values[i];
      }
    });

    return obj;
  }

  extractUpdateValues(sql, values) {
    const obj = {};
    const setMatch = sql.match(/\bSET\s+(.+?)\s+WHERE\b/i);
    if (!setMatch) return obj;

    const setClauses = setMatch[1].split(',');

    setClauses.forEach((clause) => {
      const trimmed = clause.trim();

      // Skip timestamp fields that should be auto-generated
      if (/updated_at\s*=\s*CURRENT_TIMESTAMP/i.test(trimmed)) {
        return;
      }

      const match = trimmed.match(/^([a-z_]+)\s*=\s*\$(\d+)$/i);
      if (match) {
        const column = match[1];
        const valueIndex = parseInt(match[2], 10) - 1;
        obj[column] = values[valueIndex];
      }
    });

    return obj;
  }

  matchesWhere(row, whereClause, values) {
    if (!whereClause || !values || values.length === 0) return true;

    const normalized = whereClause.replace(/\s+/g, ' ').trim();
    const conditions = normalized.split(/\s+AND\s+/i).map(part => part.trim());

    return conditions.every((condition) => {
      const equalsPlaceholder = condition.match(/^([a-z_]+)\s*=\s*\$(\d+)$/i);
      if (equalsPlaceholder) {
        const field = equalsPlaceholder[1];
        const valueIndex = parseInt(equalsPlaceholder[2], 10) - 1;
        return row[field] === values[valueIndex];
      }

      const greaterThanNow = condition.match(/^([a-z_]+)\s*>\s*CURRENT_TIMESTAMP$/i);
      if (greaterThanNow) {
        const field = greaterThanNow[1];
        if (!row[field]) return false;
        return new Date(row[field]) > new Date();
      }

      const lessThanOrEqualNow = condition.match(/^([a-z_]+)\s*<=\s*CURRENT_TIMESTAMP$/i);
      if (lessThanOrEqualNow) {
        const field = lessThanOrEqualNow[1];
        if (!row[field]) return false;
        return new Date(row[field]) <= new Date();
      }

      // If the condition pattern is not recognized, do not filter it out.
      return true;
    });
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
