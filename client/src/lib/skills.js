/** Bringing orders and meeting guests: the service, the server's name for it, and what drives up in the picture. */
export const CARRIES = [['Food', 'Food delivery', 'Bike'], ['Grocery', 'Grocery delivery', 'Auto'], ['Pharmacy', 'Medicine delivery', 'Bike'], ['Shopping', 'Shopping delivery', 'Van'], ['Stay', 'Stay welcome', 'Sedan']];
/** What a partner can be trusted with. The names are the server's. */
export const SKILLS = [['Food delivery', 'Deliver food'], ['Grocery delivery', 'Deliver groceries'], ['Medicine delivery', 'Deliver medicines'], ['Shopping delivery', 'Deliver shopping'], ['Stay welcome', 'Meet hotel guests'], ['Ride', 'Drive passengers'], ['Cleaning', 'Cleaning'], ['Plumbing', 'Plumbing'], ['Electrical', 'Electrical work'], ['AC Repair', 'AC repair'], ['Salon', 'Hair and beauty'], ['Repair', 'Painting and furniture']];
/** Work inside a home needs a trade. Nobody does both kinds. */
export const isTrade = (skill) => !/Ride|delivery|Stay/.test(skill);
export const KINDS = [['delivery', 'Deliver and drive', 'Food, groceries, medicines, parcels and passengers. You need a vehicle and a licence.'], ['trade', 'Home help professional', 'Plumbing, electrical work, AC repair, cleaning, salon and painting. You need a trade certificate.']];
