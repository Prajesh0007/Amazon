# Melon

[![MongoDB](https://img.shields.io/badge/MongoDB_Atlas-47A248?logo=mongodb&logoColor=white)](https://www.mongodb.com/atlas)
[![Express](https://img.shields.io/badge/Express_5-000000?logo=express&logoColor=white)](https://expressjs.com)
[![React](https://img.shields.io/badge/React_19-20232A?logo=react&logoColor=61DAFB)](https://react.dev)
[![Node.js](https://img.shields.io/badge/Node.js-5FA04E?logo=nodedotjs&logoColor=white)](https://nodejs.org)
[![three.js](https://img.shields.io/badge/three.js-000000?logo=threedotjs&logoColor=white)](https://threejs.org)

Seven shops in one small 3D town: shopping, food, grocery, health, stays, rides and home help, plus desks for
sellers, captains and admins. It is a student project, and nothing in it is really for sale.

## Run it on your computer

You need Node.js 22 to 24 and MongoDB. Orders use transactions, so MongoDB has to run as a replica set, which one computer
can do alone. Atlas always does. Start your own with `--replSet rs0`, then run `rs.initiate()` once in `mongosh`.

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

Admins sign in with their password and a code from an authenticator app. They connect it the first time they open the admin desk, and nothing on the server answers them as an admin before that. If the phone and the backup codes are both lost, `npm run create-admin -- name@example.com --new-phone` lets them connect a new one. Changing `JWT_SECRET` also makes the old app useless; backup codes still work.

Sellers and captains apply under **Sell or take jobs**, and an admin accepts them in the admin desk. No account and
no password is stored in this repository.

## What each part does

| Part | Page | What you can do |
|---|---|---|
| Shopping | `/shopping-hub` | Daily deals, sizes that change the price, things bought together, compare, reviews from people who received the item, questions, news of sold-out items |
| Food | `/food-hub` | Restaurants that owners run themselves, each with a menu page to order from, vegetarian or 15-minute dishes, size and extras, an arrival time, a note for the kitchen, high-protein and lighter dishes, a table for two hours |
| Grocery | `/grocery-hub` | Daily deals, single items or a whole list, lists you save and reuse, the next free delivery time |
| Health | `/health-hub` | Send a prescription photo, order those medicines once it is approved, what to know before taking a medicine, tick off daily doses, reminders to buy again, all of it for your family too, and the same medicine for less once a pharmacist has checked it |
| Stays | `/stay-hub` | Only places with a room free on your dates, a calendar of full nights, a map, and messages with the host |
| Rides | `/ride-hub` | Six vehicles, now or up to a week ahead, stops on the way or by the hour, a start PIN, the captain on the map, saved places, a link for family, an emergency button, captains waiting nearby, how far away yours is, then rate them |
| Home help | `/genius-hub` | Describe the problem, book an hour, move it, rate the visit, ask for the same person again, see what parts cost, a free visit if the problem comes back |
| Cart and checkout | `/cart` | Offer codes, town points, gift wrap with a card, two-hour delivery times, an address book, save for later |
| Orders | `/orders` | Follow the van in 3D and the driver on a live map, print a receipt, cancel or return single items, return shopping within 7 days |
| Help | `/help` | Quick answers, and a conversation with the help desk about any order |
| Profile | `/profile` | Addresses, signed-in devices, a copy of your data, delete your account |
| Seller desk | `/seller` | Listings with priced choices, stays to rent and their guests, orders, returns, questions, a week of sales, a spreadsheet |
| Admin, one service | `/admin/Food` and so on | Sales, live orders or bookings, price and stock of each item, and the partners who bring them |
| Partner desk | `/captain-dashboard` | Live orders of every kind you are trusted with: food, groceries, medicines, shopping, hotel arrivals. Accept rides and visits, start jobs with the PIN, ask before adding an extra cost, give a job up, share your place, see ratings and a week of earnings |
| Admin desk | `/admin` (sign in at `/login`; anyone else sees "page not found") | Sales, orders, returns, prescriptions, help desk, offers, applications, people, history of admin actions |

The site speaks English, Hindi, Marathi and Tamil. Names and descriptions of things for sale stay as they were written.

The bell shows what changed with your orders, bookings and questions.

## How it is built

- **Website:** React 19, Vite, Tailwind CSS 4, Zustand, Framer Motion, Leaflet, and components adapted from React Bits.
- **3D:** three.js with React Three Fiber, in `client/src/three`. Buildings, yachts and signs are made in
  code. The city on the home page also uses photographed surfaces and a daytime sky, under 6 MB in `client/public/city`:
  tower fronts from [ambientCG](https://ambientcg.com) (CC0), ground and sky from [Poly Haven](https://polyhaven.com) (CC0). The clouds are modelled and drawn for
  this project. The 3D code loads separately, pauses off screen, and holds still for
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
- Roles are `user`, `seller`, `captain`, `pharmacist` and `admin`. A pharmacist only sees the prescriptions waiting at `/pharmacy-desk`. The API checks them on every request; the website only hides links.
- Admin actions are written to a history that the admin desk shows.

### Languages

Pages are written in English. Every piece of text passes through `client/src/i18n` on its way to the screen, so no page has
to know about languages. `words.txt` holds one sentence a line in all four; add a line there when you add text to a page.
A sentence that is not in the list stays in English. The translations have not been read by a native speaker yet.

### The database

Everything is in the MongoDB database named `town`. Each fact is kept in one place, and records point to each other by id.

| Records | Kept in |
|---|---|
| People, and what only some of them have | `users`, `captains`, `saveditems`, `shoppinglists`, `pointsentries`, `sessions` |
| Things for sale | `products`, `businesses`, `offers`, `stockalerts`, `staynights` |
| Buying and booking | `carts`, `orders`, `bookings`, `staymessages`, `tables`, `tablehours` |
| Health | `prescriptions`, `doses`, `refills` |
| Talking and running the site | `reviews`, `questions`, `tickets`, `notices`, `roleapplications`, `auditlogs`, `settings`, `ratehits` |

A few things are repeated on purpose. An order keeps the name and price of what was bought, so an old receipt never
changes. A rating average and a points balance are kept next to the thing they describe, so pages stay quick; both can be
worked out again from `reviews`, `bookings` and `pointsentries`. Addresses stay inside the person, because there are at
most six and they are always read together.

`server/migrate.js` moves records from the earlier design. It runs once, by itself, when the site connects.

### Rules the server keeps

- Prices, tax and delivery are worked out on the server. The browser sends only product ids and quantities.
- Stock goes down in one step, so two people cannot buy the last item. A double click places one order.
- Each night of a room is counted, so a stay cannot be overbooked.
- A medicine that needs a prescription can be ordered only with an approved one that names it, is in date, and has packs left.
- A seller's listing goes on sale after an admin approves it, and is checked again when its name, words or photos change.
- Sellers cannot list medicines. Only the town's own pharmacy sells them.
- Taking stock, spending points and saving an order happen together or not at all.
- A captain cannot hold two planned jobs less than two hours apart.
- People who want the same thing take turns (`utils/inTurn.js`): the last place on a van, the rooms of a stay, the seats at a table. The limits for one person hold even when everything is sent at once.
- A booking sent twice, because the connection dropped, is one booking. A price that changed while someone was looking is shown before they book.
- Prescription photos are only sent to their owner and to admins, and are deleted after 180 days.
- A ride or visit starts only with the customer's PIN, and a seller needs one to mark an order delivered. Five wrong tries lock it.
- Food, groceries with medicine, and shopping are ordered apart, because they arrive at different times.
- One person can have 5 orders on the way and hold 3 stays, 3 visits and 3 later rides. A code works once per account and per phone number.
- A driver, captain or worker is on the map only while they are on the way and chose to share it. Nothing is kept once they arrive. The page asks every five seconds; distances are a straight line and a third more, not a real route.
- A restaurant is hidden until an admin has checked it, and again after its name, photo, description or address changes.
- Captains only see jobs of the kinds an admin has agreed to. Nobody can delete their account while they owe the town.
- Tax follows the main GST rates by shop and category (`services/pricing.js`). An accountant should confirm them before real sales.
- Whoever delivers collects the cash, and the weekly statements are worked out from that. The captain's place is shown only during the job.
- Sizes and colours can each have their own stock. A size that is sold out cannot be ordered, even if others are left.
- A closed kitchen takes orders only for a delivery time when it is open.
- A stay can be cancelled until the time its host chose. Hosts can keep nights free.
- Captains who share where they wait see rides within 5 km a minute before the others.
- Uploaded photos stop at 200 MB for shops, 100 MB for customers, and prescriptions at 100 MB, so pictures can never fill the database and stop orders.
- A week is settled once, after the week when things could still be returned. This is a record: no money moves.
- Points pay for up to half of an order, and are given once it is delivered. A return takes them back, even if spent.
- An offer code works once per person, and the total on screen is the total charged.
- Sign-in, sign-up and writing have request limits, kept in the database so they hold across server instances.

## Test it

The API tests need a MongoDB server that is used only for tests. They create and drop their own databases.

```bash
mongod --dbpath ./some-empty-folder --port 27099 --replSet rs0     # in one terminal
mongosh --port 27099 --eval "rs.initiate()"          # once, for a new folder
cd server && npm test                                # in another
cd client && npm run lint && npm test && npm run build
```

Set `TEST_MONGO_URI` to use another address. GitHub runs all of this on every push, from `.github/workflows/check.yml`.

## Put it on Vercel

1. In the Vercel project, open **Storage**, choose **MongoDB Atlas** and connect the free cluster to this project. That
   sets `MONGODB_URI`. (With a cluster you already have, set `MONGO_URI` yourself and allow connections from Vercel. If both are set,
   `MONGODB_URI` is used.)
2. Redeploy. The first visit loads the sample shops and makes the secret that signs people in.
3. Sign up on the site. **After that**, set `ADMIN_EMAIL` to the same address, redeploy, and sign in again to get the admin
   desk. Emails are not verified, so never set `ADMIN_EMAIL` to an address that has no account yet: whoever signs up
   with it first would be the admin. It only ever makes the first admin, so remove it once you are in.

After an update that changes the database, run `npm run seed` with the same connection string.
`server/.env.example` lists the optional settings.

### Weekly groceries

Vercel calls `/api/jobs/daily` every morning at 7 in India and proves itself with `CRON_SECRET`. Set one, or weekly orders are
never placed. The job can run twice without ordering twice.

### Emails

Forgotten passwords, email confirmation and order news need an account at [Resend](https://resend.com) and a domain verified
there. Set `RESEND_API_KEY` and `MAIL_FROM`, then redeploy. Without them the site works and sends nothing.

`/api/health` shows whether the database is `connected`, `offline` (with the setting and what is wrong with it) or
`missing` (no address is set for this deployment).

## Not included

Only a registered pharmacist should approve prescriptions. The site keeps the photo and the decision, and checks nothing
else about them, so follow your local rules before selling real medicines.

Online payment and Google or GitHub sign-in need accounts with outside providers, so they are left out. Orders are cash on delivery.

Map data © OpenStreetMap contributors. Photos from Unsplash.
