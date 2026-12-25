import api from '../api/apiClient';

const SCRIPT = 'https://checkout.razorpay.com/v1/checkout.js';
let loading;
/** Razorpay's window is fetched only by people who pay online. */
const load = () => (loading ??= new Promise((ok, fail) => {
  const script = Object.assign(document.createElement('script'), { src: SCRIPT, onload: ok, onerror: () => { loading = null; fail(Object.assign(new Error(), { response: { data: { message: 'The payment window could not be loaded. Check your connection, or pay in cash.' } } })); } });
  document.head.append(script);
}));

/** Opens the bank's window for exactly this order. Gives back the placed order, or null if the person closed the window. */
export async function payOnline(body, method) {
  await load();
  const { data: opened } = await api.post('/pay', body);
  const paid = await new Promise((ok) => {
    new window.Razorpay({
      key: opened.key, order_id: opened.order, amount: opened.amount, currency: 'INR', name: 'Amazon Clone', description: 'Your order',
      prefill: { name: opened.name, email: opened.email, contact: `+91${opened.phone}`, method },
      theme: { color: '#1f6f6c' },
      handler: ok,
      modal: { ondismiss: () => ok(null), confirm_close: true },
    }).open();
  });
  if (!paid) return null;
  return (await api.post('/pay/done', { order: paid.razorpay_order_id, payment: paid.razorpay_payment_id, signature: paid.razorpay_signature })).data;
}
