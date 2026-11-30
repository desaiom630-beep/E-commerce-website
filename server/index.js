import 'dotenv/config';
import process from 'node:process';
import { Buffer } from 'node:buffer';
import express from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import rateLimit from 'express-rate-limit';
import { pool, initializeDatabase } from './db.js';

const app = express();
const port = Number(process.env.PORT || 3001);
const jwtSecret = process.env.JWT_SECRET;

if (!jwtSecret || jwtSecret.length < 32) {
  throw new Error('JWT_SECRET is required and must be at least 32 characters.');
}

app.use(express.json({ limit: '100kb' }));
app.use('/api/auth', rateLimit({ windowMs: 15 * 60 * 1000, limit: 30 }));

const productFields = `id, name, category, price::float AS price, rating::float AS rating,
  reviews, image, is_new AS "isNew", description, stock`;
const orderFields = `id, user_id AS "userId", status, total::float AS total,
  shipping_name AS "shippingName", shipping_address AS "shippingAddress",
  shipping_city AS "shippingCity", shipping_postal_code AS "shippingPostalCode",
  payment_method AS "paymentMethod", created_at AS "createdAt"`;

function signUser(user) {
  return {
    token: jwt.sign({ sub: user.id, role: user.role }, jwtSecret, { expiresIn: '1d' }),
    user: { id: user.id, name: user.name, email: user.email, role: user.role },
  };
}

function authenticate(req, res, next) {
  const token = req.headers.authorization?.replace(/^Bearer\s+/i, '');
  if (!token) return res.status(401).json({ error: 'Please sign in to continue.' });
  try {
    req.auth = jwt.verify(token, jwtSecret);
    next();
  } catch {
    return res.status(401).json({ error: 'Your session has expired. Please sign in again.' });
  }
}

function requireAdmin(req, res, next) {
  if (req.auth.role !== 'admin') return res.status(403).json({ error: 'Admin access is required.' });
  next();
}

function cleanText(value, maxLength = 500) {
  return typeof value === 'string' ? value.trim().slice(0, maxLength) : '';
}

function validateProduct(body) {
  body = body || {};
  const name = cleanText(body.name, 160);
  const category = cleanText(body.category, 80);
  const image = cleanText(body.image, 1000);
  const description = cleanText(body.description, 2000);
  const price = Number(body.price);
  const stock = Number(body.stock);
  if (!name || !category || !image || !Number.isFinite(price) || price < 0 || price > 9999999999.99 ||
      !Number.isInteger(stock) || stock < 0 || stock > 2147483647) return null;
  return { name, category, image, description, price, stock, isNew: body.isNew === true };
}

function positiveId(value) {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

app.get('/api/health', (_req, res) => res.json({ status: 'ok' }));

app.post('/api/auth/register', async (req, res, next) => {
  try {
    const body = req.body || {};
    const name = cleanText(body.name, 100);
    const email = cleanText(body.email, 254).toLowerCase();
    const password = typeof body.password === 'string' ? body.password : '';
    if (name.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
        password.length < 8 || Buffer.byteLength(password, 'utf8') > 72) {
      return res.status(400).json({ error: 'Enter your name, a valid email, and a password of 8 to 72 bytes.' });
    }
    const hash = await bcrypt.hash(password, 12);
    const { rows } = await pool.query(
      `INSERT INTO users (name, email, password_hash)
       VALUES ($1, $2, $3)
       RETURNING id, name, email, role`,
      [name, email, hash],
    );
    return res.status(201).json(signUser(rows[0]));
  } catch (error) {
    if (error.code === '23505') return res.status(409).json({ error: 'An account with that email already exists.' });
    return next(error);
  }
});

app.post('/api/auth/login', async (req, res, next) => {
  try {
    const body = req.body || {};
    const email = cleanText(body.email, 254).toLowerCase();
    const password = typeof body.password === 'string' ? body.password : '';
    if (Buffer.byteLength(password, 'utf8') > 72) {
      return res.status(401).json({ error: 'Email or password is incorrect.' });
    }
    const { rows } = await pool.query(
      'SELECT id, name, email, role, password_hash FROM users WHERE lower(email) = $1',
      [email],
    );
    const user = rows[0];
    if (!user || !(await bcrypt.compare(password, user.password_hash))) {
      return res.status(401).json({ error: 'Email or password is incorrect.' });
    }
    return res.json(signUser(user));
  } catch (error) {
    return next(error);
  }
});

app.get('/api/auth/me', authenticate, async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      'SELECT id, name, email, role FROM users WHERE id = $1',
      [req.auth.sub],
    );
    if (!rows[0]) return res.status(401).json({ error: 'Account no longer exists.' });
    return res.json({ user: rows[0] });
  } catch (error) {
    return next(error);
  }
});

app.get('/api/products', async (_req, res, next) => {
  try {
    const { rows } = await pool.query(`SELECT ${productFields} FROM products ORDER BY id`);
    return res.json({ products: rows });
  } catch (error) {
    return next(error);
  }
});

app.post('/api/products', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const product = validateProduct(req.body);
    if (!product) return res.status(400).json({ error: 'Provide a name, category, image URL, non-negative price and stock.' });
    const { rows } = await pool.query(
      `INSERT INTO products (name, category, price, image, description, stock, is_new)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING ${productFields}`,
      [product.name, product.category, product.price, product.image, product.description, product.stock, product.isNew],
    );
    return res.status(201).json({ product: rows[0] });
  } catch (error) {
    return next(error);
  }
});

app.put('/api/products/:id', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const id = positiveId(req.params.id);
    if (!id) return res.status(400).json({ error: 'Product ID must be a positive integer.' });
    const product = validateProduct(req.body);
    if (!product) return res.status(400).json({ error: 'Provide a name, category, image URL, non-negative price and stock.' });
    const { rows } = await pool.query(
      `UPDATE products SET name=$1, category=$2, price=$3, image=$4, description=$5, stock=$6, is_new=$7
       WHERE id=$8 RETURNING ${productFields}`,
      [product.name, product.category, product.price, product.image, product.description, product.stock,
        product.isNew, id],
    );
    if (!rows[0]) return res.status(404).json({ error: 'Product not found.' });
    return res.json({ product: rows[0] });
  } catch (error) {
    return next(error);
  }
});

app.delete('/api/products/:id', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const id = positiveId(req.params.id);
    if (!id) return res.status(400).json({ error: 'Product ID must be a positive integer.' });
    const result = await pool.query('DELETE FROM products WHERE id=$1', [id]);
    if (!result.rowCount) return res.status(404).json({ error: 'Product not found.' });
    return res.status(204).end();
  } catch (error) {
    return next(error);
  }
});

app.post('/api/orders', authenticate, async (req, res, next) => {
  const client = await pool.connect();
  try {
    const body = req.body || {};
    const shipping = body.shipping || {};
    const name = cleanText(shipping.name, 100);
    const address = cleanText(shipping.address, 250);
    const city = cleanText(shipping.city, 100);
    const postalCode = cleanText(shipping.postalCode, 20);
    const items = body.items;
    if (!name || !address || !city || !postalCode || !Array.isArray(items) || items.length === 0 ||
        items.length > 50 || items.some((item) => !item ||
          !Number.isSafeInteger(Number(item.productId)) || Number(item.productId) < 1 ||
          !Number.isSafeInteger(Number(item.quantity)) || Number(item.quantity) < 1 || Number(item.quantity) > 99) ||
        new Set(items.map((item) => Number(item?.productId))).size !== items.length) {
      return res.status(400).json({ error: 'Enter a complete shipping address and valid cart items.' });
    }

    await client.query('BEGIN');
    let total = 0;
    const orderItems = [];
    for (const item of items) {
      const { rows } = await client.query(
        'SELECT id, name, price::float AS price, stock FROM products WHERE id=$1 FOR UPDATE',
        [Number(item.productId)],
      );
      const product = rows[0];
      const quantity = Number(item.quantity);
      if (!product || product.stock < quantity) {
        await client.query('ROLLBACK');
        return res.status(409).json({ error: `${product?.name || 'A product'} is unavailable in the requested quantity.` });
      }
      total += Math.round(product.price * 100) * quantity;
      orderItems.push({ ...product, quantity });
    }

    const { rows: orderRows } = await client.query(
      `INSERT INTO orders (user_id, total, shipping_name, shipping_address, shipping_city,
        shipping_postal_code)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING ${orderFields}`,
      [req.auth.sub, total / 100, name, address, city, postalCode],
    );
    for (const item of orderItems) {
      await client.query(
        'INSERT INTO order_items (order_id, product_id, product_name, unit_price, quantity) VALUES ($1, $2, $3, $4, $5)',
        [orderRows[0].id, item.id, item.name, item.price, item.quantity],
      );
      await client.query('UPDATE products SET stock = stock - $1 WHERE id = $2', [item.quantity, item.id]);
    }
    await client.query('COMMIT');
    return res.status(201).json({ order: { ...orderRows[0], items: orderItems } });
  } catch (error) {
    await client.query('ROLLBACK');
    return next(error);
  } finally {
    client.release();
  }
});

app.get('/api/orders', authenticate, async (req, res, next) => {
  try {
    const isAdmin = req.auth.role === 'admin';
    const { rows } = await pool.query(
      `SELECT o.${orderFields.split(', ').join(', o.')}, u.name AS "customerName", u.email AS "customerEmail",
        COALESCE(json_agg(json_build_object('productId', oi.product_id, 'name', oi.product_name,
          'price', oi.unit_price::float, 'quantity', oi.quantity)) FILTER (WHERE oi.id IS NOT NULL), '[]') AS items
       FROM orders o JOIN users u ON u.id=o.user_id
       LEFT JOIN order_items oi ON oi.order_id=o.id
       ${isAdmin ? '' : 'WHERE o.user_id = $1'}
       GROUP BY o.id, u.name, u.email ORDER BY o.created_at DESC`,
      isAdmin ? [] : [req.auth.sub],
    );
    return res.json({ orders: rows });
  } catch (error) {
    return next(error);
  }
});

app.patch('/api/orders/:id/status', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const id = positiveId(req.params.id);
    if (!id) return res.status(400).json({ error: 'Order ID must be a positive integer.' });
    const validStatuses = ['placed', 'processing', 'shipped', 'delivered', 'cancelled'];
    if (!validStatuses.includes(req.body?.status)) {
      return res.status(400).json({ error: 'Choose a valid order status.' });
    }
    const { rows } = await pool.query(
      `UPDATE orders SET status=$1 WHERE id=$2 RETURNING ${orderFields}`,
      [req.body.status, id],
    );
    if (!rows[0]) return res.status(404).json({ error: 'Order not found.' });
    return res.json({ order: rows[0] });
  } catch (error) {
    return next(error);
  }
});

app.use((error, _req, res, next) => {
  if (res.headersSent) return next(error);
  if (error.status >= 400 && error.status < 500) {
    return res.status(error.status).json({ error: 'Request must contain valid JSON.' });
  }
  console.error(error);
  return res.status(500).json({ error: 'The server could not complete the request.' });
});

await initializeDatabase();
app.listen(port, () => console.log(`NexusMart API listening on http://localhost:${port}`));

process.on('SIGINT', async () => {
  await pool.end();
  process.exit(0);
});
