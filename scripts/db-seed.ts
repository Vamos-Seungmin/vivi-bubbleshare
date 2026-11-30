import { seedSource } from '../src/db/seed';
import { pool } from '../src/db/client';

async function main() {
  const topics = await seedSource();
  if (!process.argv.includes('--raw-only')) {
    const { seedAnalyses } = await import('../src/domain/analysis');
    await seedAnalyses(topics);
  }
  const result = await pool.query(
    'select count(*) as raw,count(*) filter(where included) as included from v_observation_quality'
  );
  console.log('VIVI sample data ready.', result.rows[0]);
}
main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
