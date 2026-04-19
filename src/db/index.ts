import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from './schema.js';
import * as dotenv from 'dotenv';
dotenv.config();

// Create postgres connection
const client = postgres(process.env.DATABASE_URL as string);

export const db = drizzle(client, { schema });
