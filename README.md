# Amazon Clone

Seven shops in one small 3D town: shopping, food, grocery, health, stays, rides and home help, plus desks for
sellers, captains and admins. It is a student project. It is not connected to Amazon, and no payment is ever taken.

## Run it on your computer

You need Node.js 22 to 24 and MongoDB.

```bash
# 1. The API, on http://localhost:5000
cd server
npm install
cp .env.example .env        # then fill in JWT_SECRET, the file explains how
npm run seed                # sample products, stays, rides and services
npm run dev

# 2. The website, on http://localhost:5173 (in a second terminal)
cd client
npm install
npm run dev
```

Without a database the site still opens. It shows the sample items and switches off accounts, orders and bookings.

### Make yourself an admin

Sign up on the website, then run this with the same email address:

```bash
cd server
npm run create-admin -- you@example.com
```

Sellers and captains apply under **Sell or take jobs**, and an admin accepts them in the admin desk. No account and
no password is stored in this repository.

## What each part does

| Part | Page | What you can do |
|---|---|---|
| Shopping | `/shopping-hub` | Filter, compare, choose sizes and colours, review, ask questions, hear when a sold-out item is back |
| Food | `/food-hub` | Pick a kitchen, vegetarian or 15-minute dishes, leave the kitchen a note |
| Grocery | `/grocery-hub` | Add single items or a whole list, see the next free delivery time |
| Health | `/health-hub` | Items that need no prescription, with reminders to buy them again |
| Stays | `/stay-hub` | Only places with a room free on your dates, and a calendar of full nights |
| Rides | `/ride-hub` | Six vehicles, now or up to a week ahead, then rate the captain |
| Home help | `/genius-hub` | Describe the problem, book an hour, move it, rate the visit |
| Cart and checkout | `/cart` | Offer codes, two-hour delivery times, an address book, a note, save for later |
| Orders | `/orders` | Follow the van in 3D, print a receipt, return shopping within 7 days |
| Seller desk | `/seller` | Listings with choices, orders, returns, open questions, a week of sales |
| Captain desk | `/captain-dashboard` | Accept rides and visits, see ratings and a week of earnings |
| Admin desk | `/admin` | Sales, orders, returns, offers, applications, people, history of admin actions |

The bell shows what changed with your orders, bookings and questions.

## How it is built

- **Website:** React 19, Vite, Tailwind CSS 4, Zustand, Framer Motion, Leaflet, and components adapted from React Bits.
- **3D:** three.js with React Three Fiber, in `client/src/three`. Buildings, vehicles, surfaces and signs are made in
  code, so there are no model files to download. The 3D code loads separately, pauses off screen, and holds still for
  people who ask for less motion. Shop names on the buildings are invented.
- **Motion:** `client/src/motion.css` turns pages like the faces of a drum, rolls cards up as you scroll and carries a
  photo from a card to its page. It uses the browser's own page and scroll animations, so browsers without them, and
  people who ask for less motion, get the same pages standing still.
- **API:** Express 5 and Mongoose 9, in `server`. Every input is checked with Zod.
- **Hosting:** Vercel, set up in `vercel.json`.

### Sign-in and roles

- Access tokens last 15 minutes and stay in memory. The refresh token is a cookie that scripts cannot read, changes on
  every use, and is stored only as a hash.
- Changing a password, being suspended or choosing "Sign out everywhere" ends other sessions at once.
- Roles are `user`, `seller`, `captain` and `admin`. The API checks them on every request; the website only hides links.
- Admin actions are written to a history that the admin desk shows.

### Rules the server keeps

- Prices, tax and delivery are worked out on the server. The browser sends only product ids and quantities.
- Stock goes down in one step, so two people cannot buy the last item. A double click places one order.
- Each night of a room is counted, so a stay cannot be overbooked.
- An offer code works once per person, and the total on screen is the total charged.
- Sign-in, sign-up and writing have request limits, kept in the database so they hold across server instances.

## Test it

The API tests need a MongoDB server that is used only for tests. They create and drop their own databases.

```bash
mongod --dbpath ./some-empty-folder --port 27099     # in one terminal
cd server && npm test                                # in another
cd client && npm run lint && npm run build
```

Set `TEST_MONGO_URI` to use another address.

## Put it on Vercel

1. Create a MongoDB Atlas cluster and allow connections from Vercel.
2. In the Vercel project, under Settings, Environment Variables, set `MONGO_URI` and `JWT_SECRET` (32 or more random
   characters). `server/.env.example` lists the optional ones.
3. Deploy, then run `npm run seed` with the same `MONGO_URI`. Run it again after an update that changes the database.
4. Sign up on the site and run `create-admin` for your email.

`/api/health` shows whether the database is connected.

## Not included

Online payment, password reset by email, and Google or GitHub sign-in need accounts with outside providers, so they
are left out. Orders are cash on delivery.

Map data © OpenStreetMap contributors. Photos from Unsplash.
