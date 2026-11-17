const { Pool } = require('pg');
const config = require('./config');

const pool = new Pool({
  ...config.db,
  max: 10,
  connectionTimeoutMillis: 3000,
});

module.exports = pool;
