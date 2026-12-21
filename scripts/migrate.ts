import { readFile } from 'node:fs/promises';
import { Pool } from 'pg';
import { getMigrations } from 'better-auth/db/migration';
import { authOptions, pool } from '../server/auth.js';
const db=new Pool({connectionString:process.env.DATABASE_URL_UNPOOLED,max:1});
try {
 const migration=await getMigrations(authOptions('http://localhost:5174',db));
 await migration.runMigrations();
 await db.query(await readFile(new URL('../migrations/001-game.sql',import.meta.url),'utf8'));
 await db.query(await readFile(new URL('../migrations/002-room-presence.sql',import.meta.url),'utf8'));
 console.log('Auth and game schema ready.');
} finally {await db.end();await pool.end();}
