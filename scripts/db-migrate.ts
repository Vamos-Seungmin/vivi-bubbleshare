import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { pool } from '../src/db/client';

async function main() {
  const client = await pool.connect();
  try {
    // Multiple app starts may target the same persistent volume.
    await client.query("select pg_advisory_lock(hashtext('vivi:migrate'))");
    await migrate(drizzle(client), { migrationsFolder: './drizzle' });
    console.log('VIVI database migrations applied.');
  } finally {
    await client.query("select pg_advisory_unlock(hashtext('vivi:migrate'))");
    client.release();
  }
}
main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
