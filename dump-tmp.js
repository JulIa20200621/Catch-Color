const mysql = require('mysql2/promise');
const fs = require('fs');
require('dotenv').config({ path: '/mnt/agents/output/app/.env' });

const esc = (v) => {
  if (v === null || v === undefined) return 'NULL';
  if (typeof v === 'number' || typeof v === 'bigint') return String(v);
  if (v instanceof Date) return `'${v.toISOString().slice(0, 19).replace('T', ' ')}'`;
  if (Buffer.isBuffer(v)) return `X'${v.toString('hex')}'`;
  return `'${String(v).replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, '\\n').replace(/\r/g, '\\r')}'`;
};

(async () => {
  const conn = await mysql.createConnection(process.env.DATABASE_URL);
  const [tables] = await conn.query('SHOW TABLES');
  const names = tables.map((r) => Object.values(r)[0]);
  let out = `-- Color Catch 数据库完整备份\n-- 导出时间: ${new Date().toISOString()}\n-- 共 ${names.length} 张表\n\nSET NAMES utf8mb4;\nSET FOREIGN_KEY_CHECKS=0;\n\n`;
  for (const name of names) {
    const [[create]] = await conn.query(`SHOW CREATE TABLE \`${name}\``);
    out += `DROP TABLE IF EXISTS \`${name}\`;\n${create['Create Table']};\n\n`;
    const [rows] = await conn.query(`SELECT * FROM \`${name}\``);
    if (rows.length > 0) {
      const cols = Object.keys(rows[0]);
      const CHUNK = 100;
      for (let i = 0; i < rows.length; i += CHUNK) {
        const vals = rows.slice(i, i + CHUNK).map((r) => `(${cols.map((c) => esc(r[c])).join(',')})`).join(',\n');
        out += `INSERT INTO \`${name}\` (${cols.map((c) => `\`${c}\``).join(',')}) VALUES\n${vals};\n\n`;
      }
    }
    out += `-- 表 ${name} 共 ${rows.length} 行\n\n`;
  }
  out += 'SET FOREIGN_KEY_CHECKS=1;\n';
  fs.writeFileSync('/mnt/agents/output/color-catch-数据库备份-2026-07-25.sql', out);
  console.log('完成，表数:', names.length, '大小:', (out.length / 1024 / 1024).toFixed(2), 'MB');
  await conn.end();
})().catch((e) => { console.error(e.message); process.exit(1); });
