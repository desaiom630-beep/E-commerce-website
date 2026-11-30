# NexusMart E-commerce

A React product catalog with an Express API and PostgreSQL persistence. Customers can search and filter the catalog, add items to a cart, register/sign in, and place cash-on-delivery orders. Admins can manage products and order status.

## Run locally

1. Install Node.js and PostgreSQL.
2. Create a PostgreSQL database named `nexusmart`.
3. Copy `.env.example` to `.env` and set `DATABASE_URL`, a random `JWT_SECRET` of at least 32 characters, and the admin email/password. The bootstrap admin password must be at least 12 characters.
4. Install dependencies and run both servers:

   ```sh
   npm install
   npm run dev:all
   ```

5. Open the Vite URL printed in the terminal (typically `http://localhost:5173/E-commerce-website/`).

On first API startup, the schema is created and the starter catalog is inserted. Existing products are not overwritten on later starts. The configured admin account is created if that email is not already registered; account roles cannot be selected at public registration.

## API

- `GET /api/products` — catalog
- `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me` — accounts
- `POST /api/products`, `PUT /api/products/:id`, `DELETE /api/products/:id` — admin product management
- `POST /api/orders`, `GET /api/orders` — place an order and view the caller's orders (admins see all)
- `PATCH /api/orders/:id/status` — admin order status updates

Protected API calls use a bearer token. Order totals and product stock are verified and updated transactionally by the API; checkout currently records cash on delivery and does not process online payments.

The database schema is in `server/schema.sql`. `.env` contains secrets and is excluded from Git. The static GitHub Pages deployment does not host this API or PostgreSQL database; deploy the API and database separately for a production deployment.
