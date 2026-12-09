import { createClient } from '@libsql/client';

export function databaseFromClient(client) {
  const statement = (sql, args = []) => ({
    sql, args,
    bind(...values) { return statement(sql, values); },
    async first() { return (await client.execute({ sql, args })).rows[0] ?? null; },
    async all() { return { results: (await client.execute({ sql, args })).rows }; },
    async run() { const result = await client.execute({ sql, args }); return { success: true, meta: { changes: result.rowsAffected } }; },
  });
  return {
    prepare(sql) { return statement(sql); },
    async batch(statements) {
      const results = await client.batch(statements.map(({ sql, args }) => ({ sql, args })), 'write');
      return results.map(result => ({ success: true, results: result.rows, meta: { changes: result.rowsAffected } }));
    },
  };
}

export function vercelDatabase(env = process.env) {
  if (!env.TURSO_DATABASE_URL || !env.TURSO_AUTH_TOKEN) throw new Error('TURSO_DATABASE_URL and TURSO_AUTH_TOKEN are required');
  return databaseFromClient(createClient({ url: env.TURSO_DATABASE_URL, authToken: env.TURSO_AUTH_TOKEN }));
}
