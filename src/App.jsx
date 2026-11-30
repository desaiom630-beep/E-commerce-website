import { useEffect, useMemo, useState } from 'react';
import Header from './components/Header';
import FilterSidebar from './components/FilterSidebar';
import ProductGrid from './components/ProductGrid';
import CartDrawer from './components/CartDrawer';
import ProductDetailsModal from './components/ProductDetailsModal';
import AuthModal from './components/AuthModal';
import CheckoutModal from './components/CheckoutModal';
import AdminPanel from './components/AdminPanel';
import { apiRequest, getToken, saveToken } from './api';

function App() {
  const [products, setProducts] = useState([]);
  const [catalogError, setCatalogError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState('All');
  const [activePriceRange, setActivePriceRange] = useState({ label: 'All', min: 0, max: Infinity });
  const [minRating, setMinRating] = useState(0);
  const [cartItems, setCartItems] = useState([]);
  const [user, setUser] = useState(null);
  const [notice, setNotice] = useState('');
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isAuthOpen, setIsAuthOpen] = useState(false);
  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);
  const [isAdminOpen, setIsAdminOpen] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState(null);

  const loadProducts = async () => {
    try {
      const result = await apiRequest('/products', { token: null });
      setProducts(result.products);
      setCatalogError('');
    } catch (error) {
      setCatalogError(error.message);
    }
  };

  useEffect(() => {
    let active = true;
    apiRequest('/products', { token: null })
      .then((result) => {
        if (!active) return;
        setProducts(result.products);
        setCatalogError('');
      })
      .catch((error) => {
        if (active) setCatalogError(error.message);
      });

    const token = getToken();
    if (token) {
      apiRequest('/auth/me', { token })
        .then((result) => {
          if (active) setUser(result.user);
        })
        .catch(() => {
          if (!active) return;
          saveToken(null);
          setNotice('Your session expired. Please sign in again.');
        });
    }
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!notice) return undefined;
    const timer = window.setTimeout(() => setNotice(''), 5000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const cartCount = cartItems.reduce((sum, item) => sum + item.quantity, 0);

  const addToCart = (product) => {
    const existing = cartItems.find((item) => item.product.id === product.id);
    const quantity = (existing?.quantity || 0) + 1;
    if (quantity > product.stock) {
      setNotice(`Only ${product.stock} ${product.name} available in stock.`);
      return;
    }
    if (existing) {
      setCartItems((current) => current.map((item) =>
        item.product.id === product.id ? { ...item, quantity } : item));
    } else {
      setCartItems((current) => [...current, { product, quantity: 1 }]);
    }
    setNotice(`${product.name} added to your cart.`);
  };

  const updateCartQuantity = (productId, quantity) => {
    if (quantity < 1) return;
    const product = products.find((item) => item.id === productId);
    if (product && quantity > product.stock) {
      setNotice(`Only ${product.stock} ${product.name} available in stock.`);
      return;
    }
    setCartItems((current) => current.map((item) =>
      item.product.id === productId ? { ...item, quantity } : item));
  };

  const removeFromCart = (productId) => {
    setCartItems((current) => current.filter((item) => item.product.id !== productId));
  };

  const handleAuth = async ({ mode, ...credentials }) => {
    const result = await apiRequest(`/auth/${mode === 'register' ? 'register' : 'login'}`, {
      token: null,
      method: 'POST',
      body: JSON.stringify(credentials),
    });
    saveToken(result.token);
    setUser(result.user);
    setNotice(`Welcome${mode === 'register' ? ' to NexusMart' : ' back'}, ${result.user.name}.`);
  };

  const signOut = () => {
    saveToken(null);
    setUser(null);
    setIsAuthOpen(false);
    setNotice('You have signed out.');
  };

  const startCheckout = () => {
    setIsCartOpen(false);
    if (!user) {
      setIsAuthOpen(true);
      setNotice('Sign in or create an account before checkout.');
      return;
    }
    setIsCheckoutOpen(true);
  };

  const placeOrder = async (shipping) => {
    const result = await apiRequest('/orders', {
      method: 'POST',
      body: JSON.stringify({
        shipping,
        items: cartItems.map(({ product, quantity }) => ({ productId: product.id, quantity })),
      }),
    });
    setCartItems([]);
    setIsCheckoutOpen(false);
    setNotice(`Order #${result.order.id} placed successfully. Payment is due on delivery.`);
    await loadProducts();
  };

  const filteredProducts = useMemo(() => products.filter((product) => {
    const query = searchQuery.toLowerCase();
    const matchesSearch = product.name.toLowerCase().includes(query) ||
      product.category.toLowerCase().includes(query);
    const matchesCategory = activeCategory === 'All' || product.category === activeCategory;
    const matchesPrice = product.price >= activePriceRange.min && product.price <= activePriceRange.max;
    const matchesRating = product.rating >= minRating;
    return matchesSearch && matchesCategory && matchesPrice && matchesRating;
  }), [products, searchQuery, activeCategory, activePriceRange, minRating]);

  return (
    <div className="app-container">
      <Header
        searchQuery={searchQuery}
        setSearchQuery={setSearchQuery}
        cartCount={cartCount}
        user={user}
        onProfileClick={() => setIsAuthOpen(true)}
        onCartClick={() => setIsCartOpen(true)}
        onAdminClick={() => setIsAdminOpen(true)}
      />

      {notice && <div className="app-notice" role="status">{notice}</div>}
      {catalogError ? (
        <div className="catalog-state" role="alert">
          <h2>Product catalog unavailable</h2>
          <p>{catalogError}</p>
          <button onClick={loadProducts}>Try again</button>
        </div>
      ) : (
        <main className="main-content">
          <FilterSidebar
            activeCategory={activeCategory}
            setActiveCategory={setActiveCategory}
            activePriceRange={activePriceRange}
            setActivePriceRange={setActivePriceRange}
            minRating={minRating}
            setMinRating={setMinRating}
          />
          <ProductGrid
            products={filteredProducts}
            onAddToCart={addToCart}
            onProductClick={setSelectedProduct}
          />
        </main>
      )}

      <AuthModal
        isOpen={isAuthOpen}
        user={user}
        onClose={() => setIsAuthOpen(false)}
        onSubmit={handleAuth}
        onSignOut={signOut}
      />
      <CartDrawer
        isOpen={isCartOpen}
        onClose={() => setIsCartOpen(false)}
        cartItems={cartItems}
        onUpdateQuantity={updateCartQuantity}
        onRemoveItem={removeFromCart}
        onCheckout={startCheckout}
      />
      <CheckoutModal
        isOpen={isCheckoutOpen}
        cartItems={cartItems}
        onClose={() => setIsCheckoutOpen(false)}
        onSubmit={placeOrder}
      />
      <AdminPanel
        isOpen={isAdminOpen && user?.role === 'admin'}
        onClose={() => setIsAdminOpen(false)}
        onProductsChanged={loadProducts}
      />
      <ProductDetailsModal
        product={selectedProduct}
        isOpen={!!selectedProduct}
        onClose={() => setSelectedProduct(null)}
        onAddToCart={addToCart}
      />
    </div>
  );
}

export default App;
