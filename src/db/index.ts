import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool, type PoolConfig } from 'pg';
import * as schema from './schema.ts';

declare global {
  var _postgresPool: Pool | undefined;
}

function buildPoolConfig(): PoolConfig {
  const connectionString =
    process.env['DATABASE_URL'] ||
    process.env['POSTGRES_URL'] ||
    process.env['NEON_DATABASE_URL'];

  if (connectionString) {
    const isLocal = /@(localhost|127\.0\.0\.1|\[::1\])(?::|\/)/.test(connectionString);
    return {
      connectionString,
      max: 3,
      connectionTimeoutMillis: 15000,
      idleTimeoutMillis: 30000,
      ...(isLocal ? {} : { ssl: { rejectUnauthorized: false } }),
    };
  }

  return {
    host: process.env['SQL_HOST'],
    user: process.env['SQL_USER'] ?? process.env['SQL_ADMIN_USER'],
    password: process.env['SQL_PASSWORD'] ?? process.env['SQL_ADMIN_PASSWORD'],
    database: process.env['SQL_DB_NAME'],
    max: 3,
    connectionTimeoutMillis: 15000,
  };
}

export const createPool = () => {
  if (!global._postgresPool) {
    global._postgresPool = new Pool(buildPoolConfig());

    global._postgresPool.on('error', (err) => {
      console.error('Unexpected error on idle SQL pool client:', err);
    });
  }
  return global._postgresPool;
};

const pool = createPool();
export const db = drizzle(pool, { schema });
