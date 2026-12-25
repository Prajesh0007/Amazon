import { BedDouble, CarTaxiFront, Carrot, Package, Pill, UtensilsCrossed, Wrench } from 'lucide-react';

/** The seven sites that share this app. `id` matches the API's serviceType, and `shop` is the name over its door in the city. */
export const SERVICES = [
  { id: 'Shopping', name: 'Shopping', shop: 'Rang Bazaar', path: '/shopping-hub', icon: Package },
  { id: 'Food', name: 'Food', shop: 'Swaad Gali', path: '/food-hub', icon: UtensilsCrossed },
  { id: 'Grocery', name: 'Grocery', shop: 'Taaza Mandi', path: '/grocery-hub', icon: Carrot },
  { id: 'Pharmacy', name: 'Health', shop: 'Sehat Kunj', path: '/health-hub', icon: Pill },
  { id: 'Stay', name: 'Stays', shop: 'Atithi Mahal', path: '/stay-hub', icon: BedDouble },
  { id: 'Ride', name: 'Rides', shop: 'Sawari Adda', path: '/ride-hub', icon: CarTaxiFront },
  { id: 'HomeService', name: 'Home help', shop: 'Karigar Ghar', path: '/genius-hub', icon: Wrench },
];

export const serviceById = (id) => SERVICES.find((service) => service.id === id);

/** Goods go in the cart. Stays, rides and home help are booked for a time instead. */
export const isBooked = (serviceType) => ['Stay', 'Ride', 'HomeService'].includes(serviceType);

/** What comes in one delivery. Hot food does not wait for a parcel. */
export const PARTS = [['food', 'Food', ['Food']], ['home', 'Groceries and health', ['Grocery', 'Pharmacy']], ['shopping', 'Shopping', ['Shopping']]];
/** The parts of this cart that have something in them. */
export const partsOf = (items) => PARTS.map(([id, name, shops]) => ({ id, name, items: items.filter(({ product }) => shops.includes(product.serviceType)) })).filter((part) => part.items.length);
