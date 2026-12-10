import { readFile } from 'node:fs/promises';
import { createClient } from '@libsql/client';

const { TURSO_DATABASE_URL: url, TURSO_AUTH_TOKEN: authToken } = process.env;
if (!url || !authToken) throw new Error('Set TURSO_DATABASE_URL and TURSO_AUTH_TOKEN before migrating');
const client = createClient({ url, authToken });
await client.execute('CREATE TABLE IF NOT EXISTS ptillion_migrations (name TEXT PRIMARY KEY, applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)');
for (const name of ['0001_initial.sql', '0002_pause.sql', '0003_question_set.sql', '0004_daily_question_sets.sql']) {
  const applied = await client.execute({ sql: 'SELECT name FROM ptillion_migrations WHERE name=?', args: [name] });
  if (applied.rows.length) continue;
  const sql = await readFile(new URL(`../migrations/${name}`, import.meta.url), 'utf8');
  const statements = sql.split(';').map(part => part.trim()).filter(Boolean);
  await client.batch([...statements, { sql: 'INSERT INTO ptillion_migrations(name) VALUES(?)', args: [name] }], 'write');
  console.log(`Applied ${name}`);
}
client.close();
