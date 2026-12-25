/** The sites next to the customers' one. Each has its own front page, sign-in and desk, and shows nothing of the others. */
export const SITES = [
  {
    id: 'business', name: 'Melon Business', home: '/business', desk: '/business/desk', join: '/business/join', roles: ['seller', 'pharmacist'], hue: 'Food', scene: 'Food',
    title: 'Run your shop from here', text: 'Restaurants, shops, grocery stores, pharmacies and places to stay. Take orders, set prices and see what you earn.',
    points: [['Live orders', 'New orders appear by themselves. Accept, pack and hand over.'], ['Your menu or shelf', 'Add items with photos, prices, sizes and stock.'], ['Your money', 'See every sale and what each week comes to.']],
    joinText: 'Apply with your shop. A person looks at it before you can sell.', joinButton: 'Open a shop',
  },
  {
    id: 'partners', name: 'Melon Partners', home: '/partners', desk: '/partners/desk', join: '/partners/join', roles: ['captain'], hue: 'Ride', scene: 'Ride',
    title: 'Deliver, drive or repair', text: 'Go on duty when you like. Take food orders and rides near you, or do the visits and deliveries you are given.',
    points: [['Orders near you', 'The closest ones come first, with the pay and the distance.'], ['Everyone does their own trade', 'Delivery partners bring orders. Only checked professionals do repairs in a home.'], ['Paid by the week', 'Your pay and tips are counted for you.']],
    joinText: 'Two separate kinds of partner: delivery and driving, with a licence and RC book, or home help, with a trade certificate.', joinButton: 'Become a partner',
  },
  { id: 'admin', name: 'Melon Admin', home: '/admin', desk: '/admin', roles: ['admin'], hue: 'Pharmacy' },
];
/** Which site an address belongs to. The admin one is not mentioned to anyone who is not an admin. */
export const siteAt = (path, role) => SITES.find(({ id, home }) => (id !== 'admin' || role === 'admin') && (path === home || path.startsWith(`${home}/`)));
export const siteOfRole = (role) => SITES.find(({ roles }) => roles.includes(role));
