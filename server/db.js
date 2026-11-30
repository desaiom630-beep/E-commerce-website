import 'dotenv/config';
import process from 'node:process';
import pg from 'pg';
import bcrypt from 'bcryptjs';
import { readFile } from 'node:fs/promises';
import { products } from '../src/data.js';

const { Pool } = pg;

if (!process.env.DATABASE_URL) {
  throw new Error('DATABASE_URL is required. Copy .env.example to .env and configure PostgreSQL.');
}

export const pool = new Pool({ connectionString: process.env.DATABASE_URL });

export async function initializeDatabase() {
  const schema = await readFile(new URL('./schema.sql', import.meta.url), 'utf8');
  await pool.query(schema);

  for (const product of products) {
    await pool.query(
      `INSERT INTO products (id, name, category, price, rating, reviews, image, is_new, description, stock)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 25)
       ON CONFLICT (id) DO NOTHING`,
      [product.id, product.name, product.category, product.price, product.rating, product.reviews,
        product.image, product.isNew, product.description],
    );
  }
  await pool.query(
    `SELECT setval(pg_get_serial_sequence('products', 'id'),
      GREATEST(COALESCE((SELECT MAX(id) FROM products), 1), 1))`,
  );

  const { ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
  if (ADMIN_EMAIL && ADMIN_PASSWORD) {
    if (ADMIN_PASSWORD.length < 12) {
      throw new Error('ADMIN_PASSWORD must contain at least 12 characters.');
    }
    const existing = await pool.query('SELECT id FROM users WHERE lower(email) = lower($1)', [ADMIN_EMAIL]);
    if (existing.rowCount === 0) {
      const passwordHash = await bcrypt.hash(ADMIN_PASSWORD, 12);
      await pool.query(
        `INSERT INTO users (name, email, password_hash, role)
         VALUES ('Store Admin', lower($1), $2, 'admin')`,
        [ADMIN_EMAIL, passwordHash],
      );
    }
  }
}
