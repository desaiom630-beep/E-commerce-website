import { useEffect, useState } from 'react';
import { PackagePlus, Trash2, X } from 'lucide-react';
import { apiRequest } from '../api';
import './AdminPanel.css';

const initialProduct = {
  name: '',
  category: '',
  price: '',
  image: '',
  description: '',
  stock: '10',
  isNew: false,
};

export default function AdminPanel({ isOpen, onClose, onProductsChanged }) {
  const [products, setProducts] = useState([]);
  const [orders, setOrders] = useState([]);
  const [form, setForm] = useState(initialProduct);
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const refresh = async () => {
    setError('');
    setIsLoading(true);
    try {
      const [productResult, orderResult] = await Promise.all([
        apiRequest('/products'),
        apiRequest('/orders'),
      ]);
      setProducts(productResult.products);
      setOrders(orderResult.orders);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (!isOpen) return undefined;
    let active = true;
    Promise.all([apiRequest('/products'), apiRequest('/orders')])
      .then(([productResult, orderResult]) => {
        if (!active) return;
        setProducts(productResult.products);
        setOrders(orderResult.orders);
        setError('');
      })
      .catch((requestError) => {
        if (active) setError(requestError.message);
      });
    return () => {
      active = false;
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const updateForm = (event) => {
    const { name, value, checked, type } = event.target;
    setForm((current) => ({ ...current, [name]: type === 'checkbox' ? checked : value }));
  };

  const addProduct = async (event) => {
    event.preventDefault();
    setError('');
    try {
      await apiRequest('/products', {
        method: 'POST',
        body: JSON.stringify({ ...form, price: Number(form.price), stock: Number(form.stock) }),
      });
      setForm(initialProduct);
      await refresh();
      onProductsChanged();
    } catch (requestError) {
      setError(requestError.message);
    }
  };

  const deleteProduct = async (id) => {
    setError('');
    try {
      await apiRequest(`/products/${id}`, { method: 'DELETE' });
      await refresh();
      onProductsChanged();
    } catch (requestError) {
      setError(requestError.message);
    }
  };

  const updateOrder = async (id, status) => {
    setError('');
    try {
      await apiRequest(`/orders/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      await refresh();
    } catch (requestError) {
      setError(requestError.message);
    }
  };

  return (
    <div className="admin-overlay" onClick={onClose}>
      <section className="admin-panel" onClick={(event) => event.stopPropagation()}>
        <header className="admin-header">
          <div><p>STORE MANAGEMENT</p><h2>Admin dashboard</h2></div>
          <button className="admin-close" onClick={onClose} aria-label="Close"><X size={22} /></button>
        </header>
        {error && <p className="admin-error" role="alert">{error}</p>}
        {isLoading && <p className="admin-muted">Updating store data…</p>}
        <div className="admin-columns">
          <section className="admin-section">
            <h3><PackagePlus size={19} /> Add product</h3>
            <form className="admin-product-form" onSubmit={addProduct}>
              <input aria-label="Product name" placeholder="Product name" name="name" value={form.name} onChange={updateForm} required maxLength="160" />
              <div className="admin-form-row">
                <input aria-label="Category" placeholder="Category" name="category" value={form.category} onChange={updateForm} required maxLength="80" />
                <input aria-label="Price in rupees" placeholder="Price (₹)" name="price" type="number" min="0" step="0.01" value={form.price} onChange={updateForm} required />
              </div>
              <input aria-label="Image URL" placeholder="Image URL" name="image" type="url" value={form.image} onChange={updateForm} required />
              <input aria-label="Description" placeholder="Description" name="description" value={form.description} onChange={updateForm} maxLength="2000" />
              <div className="admin-form-row">
                <input aria-label="Stock quantity" placeholder="Stock" name="stock" type="number" min="0" step="1" value={form.stock} onChange={updateForm} required />
                <label className="admin-checkbox"><input name="isNew" type="checkbox" checked={form.isNew} onChange={updateForm} /> New arrival</label>
              </div>
              <button className="admin-primary">Add to catalog</button>
            </form>
            <h3 className="admin-subhead">Product catalog ({products.length})</h3>
            <ul className="admin-list">
              {products.map((product) => (
                <li key={product.id}>
                  <span>{product.name}<small>₹{product.price.toLocaleString('en-IN')} · {product.stock} in stock</small></span>
                  <button className="admin-delete" onClick={() => deleteProduct(product.id)} aria-label={`Delete ${product.name}`}><Trash2 size={17} /></button>
                </li>
              ))}
            </ul>
          </section>
          <section className="admin-section">
            <h3>Recent orders ({orders.length})</h3>
            {orders.length === 0 && !isLoading && <p className="admin-muted">No orders yet.</p>}
            <ul className="admin-orders">
              {orders.map((order) => (
                <li key={order.id}>
                  <div className="admin-order-heading">
                    <strong>Order #{order.id}</strong>
                    <span>₹{order.total.toLocaleString('en-IN')}</span>
                  </div>
                  <p>{order.customerName} · {order.customerEmail}</p>
                  <p>{order.items.map((item) => `${item.name} × ${item.quantity}`).join(', ')}</p>
                  <label className="admin-status-label">Status
                    <select value={order.status} onChange={(event) => updateOrder(order.id, event.target.value)}>
                      {['placed', 'processing', 'shipped', 'delivered', 'cancelled'].map((status) => (
                        <option key={status} value={status}>{status}</option>
                      ))}
                    </select>
                  </label>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </section>
    </div>
  );
}
