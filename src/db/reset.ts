import postgres from 'postgres';
import * as dotenv from 'dotenv';

dotenv.config();

const client = postgres(process.env.DATABASE_URL as string);

async function reset() {
  console.log("Dropping public schema to clean Supabase database...");
  await client`DROP SCHEMA public CASCADE`;
  await client`CREATE SCHEMA public`;
  await client`GRANT ALL ON SCHEMA public TO postgres`;
  await client`GRANT ALL ON SCHEMA public TO public`;
  console.log("✅ Database reset complete.");
  process.exit(0);
}

reset().catch((e) => {
  console.error("Error resetting database:", e);
  process.exit(1);
});
