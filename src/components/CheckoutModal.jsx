import { useState } from 'react';
import { X } from 'lucide-react';
import './CheckoutModal.css';

export default function CheckoutModal({ isOpen, cartItems, onClose, onSubmit }) {
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const total = cartItems.reduce((sum, item) => sum + item.product.price * item.quantity, 0);

  if (!isOpen) return null;

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');
    setIsSubmitting(true);
    const data = new FormData(event.currentTarget);
    try {
      await onSubmit({
        name: data.get('name'),
        address: data.get('address'),
        city: data.get('city'),
        postalCode: data.get('postalCode'),
      });
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="checkout-overlay" onClick={onClose}>
      <section className="checkout-panel" onClick={(event) => event.stopPropagation()}>
        <button className="checkout-close" onClick={onClose} aria-label="Close"><X size={22} /></button>
        <p className="checkout-eyebrow">SECURE CHECKOUT</p>
        <h2>Delivery details</h2>
        <p className="checkout-intro">Payment on delivery · Order total <strong>₹{total.toLocaleString('en-IN')}</strong></p>
        <form className="checkout-form" onSubmit={handleSubmit}>
          <label>Full name<input name="name" autoComplete="name" required maxLength="100" /></label>
          <label>Street address<input name="address" autoComplete="street-address" required maxLength="250" /></label>
          <div className="checkout-row">
            <label>City<input name="city" autoComplete="address-level2" required maxLength="100" /></label>
            <label>Postal code<input name="postalCode" autoComplete="postal-code" required maxLength="20" /></label>
          </div>
          {error && <p className="checkout-error" role="alert">{error}</p>}
          <button className="checkout-place-order" disabled={isSubmitting}>
            {isSubmitting ? 'Placing order…' : 'Place order'}
          </button>
        </form>
      </section>
    </div>
  );
}
