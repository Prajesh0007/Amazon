import { BedDouble, CarTaxiFront, Carrot, Package, Pill, UtensilsCrossed, Wrench } from 'lucide-react';

/** The seven sites that share this app. `id` matches the API's serviceType. */
export const SERVICES = [
  { id: 'Shopping', name: 'Shopping', path: '/shopping-hub', icon: Package },
  { id: 'Food', name: 'Food', path: '/food-hub', icon: UtensilsCrossed },
  { id: 'Grocery', name: 'Grocery', path: '/grocery-hub', icon: Carrot },
  { id: 'Pharmacy', name: 'Health', path: '/health-hub', icon: Pill },
  { id: 'Stay', name: 'Stays', path: '/stay-hub', icon: BedDouble },
  { id: 'Ride', name: 'Rides', path: '/ride-hub', icon: CarTaxiFront },
  { id: 'HomeService', name: 'Home help', path: '/genius-hub', icon: Wrench },
];

export const serviceById = (id) => SERVICES.find((service) => service.id === id);

/** Goods go in the cart. Stays, rides and home help are booked for a time instead. */
export const isBooked = (serviceType) => ['Stay', 'Ride', 'HomeService'].includes(serviceType);
