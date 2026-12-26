const mysql = require('mysql2/promise');

const sslConfig =
  process.env.DB_SSL === 'false' ? undefined : { rejectUnauthorized: false };

const dbConfig = process.env.DATABASE_URL
  ? {
      uri: process.env.DATABASE_URL,
      waitForConnections: true,
      connectionLimit: 10,
      connectTimeout: 20000,
      ssl: sslConfig,
    }
  : {
      host: process.env.DB_HOST,
      port: Number(process.env.DB_PORT) || 3306,
      user: process.env.DB_USER,
      password: process.env.DB_PASSWORD,
      database: process.env.DB_NAME,
      waitForConnections: true,
      connectionLimit: 10,
      connectTimeout: 20000,
      ssl: sslConfig,
    };

const pool = mysql.createPool(dbConfig);

const connectDB = async () => {
  try {
    const conn = await pool.getConnection();
    console.log('MySQL Connected');
    conn.release();
  } catch (error) {
    console.error('MySQL connection failed:', error.code, error.message);
    process.exit(1);
  }
};

module.exports = { pool, connectDB };
