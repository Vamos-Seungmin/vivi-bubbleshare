import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema';

const globalDB = globalThis as typeof globalThis & { viviPool?: Pool };
export const pool = globalDB.viviPool ?? new Pool({ connectionString: process.env.DATABASE_URL, max: 10 });
if (process.env.NODE_ENV !== 'production') globalDB.viviPool = pool;
export const db = drizzle(pool, { schema });
