import mysql from 'mysql2/promise';

const pool = mysql.createPool({
  host: '127.0.0.1',
  user: 'root',
  password: '', // Leave empty for default XAMPP MySQL setup
  database: 'rtu_campus_appointmentsystem',
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  port: 3306, // Default MySQL port
  timezone: "+08:00",
  dateStrings: true
});

export default pool;