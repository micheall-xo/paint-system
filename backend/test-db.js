require('dotenv').config();
const { Pool } = require('pg');

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
});
console.log(">>> ACTIVE DATABASE_URL:", process.env.DATABASE_URL);


(async () => {
  try {
    const r = await pool.query('SELECT now() as now');
    console.log('OK:', r.rows[0]);
    process.exit(0);
  } catch (e) {
    console.error('FAIL:', e);
    process.exit(1);
  }
})();
