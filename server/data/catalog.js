/**
 * The sample catalogue. It has two jobs:
 *   1. `npm run seed` writes it to MongoDB.
 *   2. When the database cannot be reached, the product routes serve it read-only,
 *      so visitors see a working shop window instead of an empty page.
 *
 * Ids are derived from names, so a product link stays valid before and after seeding.
 */
const crypto = require('crypto');

const makeId = (key) => crypto.createHash('sha1').update(key).digest('hex').slice(0, 24);
const photo = (id, width = 900) => `https://images.unsplash.com/photo-${id}?w=${width}&q=75&auto=format&fit=crop`;

const PHOTOS = {
  headphones: '1505740420928-5e560c06d30e', watch: '1523275335684-37898b6baf30', laptop: '1496181133206-80ce9b88a853',
  ultrabook: '1517336714731-489689fd1ca8', sneaker: '1542291026-7eec264c27ff', instant: '1526170375885-4d8ecf77b99f',
  camera: '1516035069371-29a1b244cc32', sunglasses: '1572635196237-14b3f281503f', backpack: '1553062407-98eeb64c6a62',
  phone: '1511707171634-5f897ff02aa9', keyboard: '1587829741301-dc798b83add3', tshirt: '1521572163474-6864f9cf17ab',
  speaker: '1543512214-318c7553f230', bottle: '1602143407151-7111542de6e8', gym: '1517836357463-d25dfeac3438',
  yogamat: '1601925260368-ae2f83cf8b7f', lamp: '1507473885765-e6ed057f782c', monitor: '1527443224154-c4a3942d3acf',
  mouse: '1527864550417-7fd91fc51a46', cricket: '1531415074968-036ba1b575da', jacket: '1551028719-00167b16eac5',
  burger: '1568901346375-23c9450c58cd', pizza: '1513104890138-7c749659a591', pizza2: '1565299624946-b28f40a0ae38',
  sushi: '1579871494447-9811cf80d66c', biryani: '1563379091339-03b21ab4a4f8', curry: '1585937421612-70a008356fbe',
  butterchicken: '1603894584373-5ac82b2ae398', pasta: '1621996346565-e3dbc646d9a9', pesto: '1473093295043-cdd812d0e601',
  dosa: '1668236543090-82eba5ee5976', samosa: '1601050690597-df0568f70950', salad: '1512621776951-a57141f2eefd',
  icecream: '1497034825429-c343d7c6a68f', coffee: '1509042239860-f550ce710b93', tacos: '1565299585323-38d6b0865b47',
  chai: '1571934811356-5cc061b6821f', thali: '1546833999-b9f581a1996d',
  banana: '1571771894821-ce9b6c11b08e', apple: '1560806887-1e4cd0b6cbd6', orange: '1547514701-42782101795e',
  mango: '1553279768-865429fa0078', tomato: '1592924357228-91a4daadcfea', potato: '1518977676601-b53f82aba655',
  spinach: '1576045057995-568f588f82fb', carrot: '1598170845058-32b9d6a5da37', milk: '1550583724-b2692b85b150',
  cheese: '1486297678162-eb2a19b0a32d', eggs: '1582722872445-44dc5f7e3c8f', bread: '1509440159596-0249088772ff',
  chips: '1566478989037-eec170784d0b', cookies: '1499636136210-6f4ee915583e', juice: '1600271886742-f049cd451bba',
  almond: '1508061253366-f7da158b6d46', rice: '1586201375761-83865001e31c', onion: '1618512496248-a07fe83aa8cb',
  yoghurt: '1488477181946-6428a0291777', icetea: '1556679343-c7306c1976bc',
  pills: '1584308666744-24d5c474f2ae', blister: '1550572017-edd951b55104', kit: '1603398938378-e54eab446dde',
  mask: '1584634731339-252c581abfc5', skincare: '1556228720-195a672e8a03', cream: '1556228578-0d85b1a4d571',
  toothbrush: '1607613009820-a29f7bb81c04', powder: '1593095948071-474c5cc2989d', capsules: '1471864190281-a93a3070b6de',
  stethoscope: '1505751172876-fa1923c5c528',
  pool: '1566073771259-6a8506099945', lagoon: '1571896349842-33c89424de2d', suite1: '1582719478250-c89cae4dc85b',
  suite2: '1611892440504-42a792e24d32', suite3: '1590490360182-c33d57733427', room: '1631049307264-da0ec9d70304',
  villa1: '1564013799919-ab600027ffc6', villa2: '1613490493576-7fde63acd811', villa3: '1512917774080-9991f1c4c750',
  cabin1: '1449158743715-0a90ebb6d2d8', cabin2: '1510798831971-661eb04b3739', cabin3: '1518780664697-55e3ad937233',
  flat: '1522708323590-d24dbb6b0267', bedroom: '1505693416388-ac5ce068fe85', houseboat: '1602216056096-3b40cc0c9944',
  overwater: '1520250497591-112f2f40a3f4',
  bike: '1558981403-c5f9899a28bc', hatchback: '1549317661-bd32c8ce0db2', sedan: '1494976388531-d1058494cdd8',
  suv: '1519641471654-76ce0107ad1b', suv2: '1533473359331-0135ef1b58bf', electric: '1560958089-b8a1929cea89',
  clean1: '1581578731548-c64695cc6952', clean2: '1563453392212-326f5e854473', tap: '1585704032915-c3400ca199e7',
  pipes: '1607472586893-edb57bdc0e39', wiring: '1621905251189-08b45d6a269e', panel: '1621905252507-b35492cc74b4',
  salon1: '1560066984-138dadb4c035', salon2: '1522337360788-8b13dee7a37e', paint: '1562259949-e8e7689d7828',
  drill: '1504148455328-c376907d081c', spa: '1544161515-4ab6ce6db874',
};

const AREAS = { 'Lower Parel': [18.9966, 72.8302], 'Ballard Estate': [18.9375, 72.8412], Matunga: [19.0274, 72.8571], Fort: [18.9345, 72.8371], Dadar: [19.0186, 72.8436], Mumbai: [19.0544, 72.8406], Andheri: [19.1197, 72.8464] };
const BUSINESSES = [
  // `was` is an earlier name. The record keeps the id it got from it, so old orders and items still find their shop.
  { name: 'Rang Bazaar', was: 'Harbour Goods', businessType: 'Warehouse', tags: ['Electronics', 'Fashion', 'Sports'], area: 'Lower Parel', avgDeliveryTime: '1 to 2 days' },
  { name: 'Dockyard Kitchen', businessType: 'Restaurant', tags: ['Burgers', 'Pizza', 'Italian'], area: 'Ballard Estate', seats: 24, hours: { opens: 10, closes: 23 }, avgCostForTwo: 700, avgDeliveryTime: '25 mins' },
  { name: 'Matunga Mess', businessType: 'Restaurant', tags: ['Indian', 'Thali', 'Dosa'], area: 'Matunga', seats: 30, hours: { opens: 7, closes: 22 }, avgCostForTwo: 450, avgDeliveryTime: '30 mins' },
  { name: 'Taaza Mandi', was: 'Crawford Greens', businessType: 'GroceryStore', tags: ['Fruit', 'Vegetables', 'Dairy'], area: 'Fort', avgDeliveryTime: '12 mins' },
  { name: 'Sehat Kunj', was: 'Lotus Pharmacy', businessType: 'Pharmacy', tags: ['Medicine', 'Personal care'], area: 'Dadar', avgDeliveryTime: '30 mins' },
  { name: 'Atithi Mahal', was: 'Konkan Stays', businessType: 'Stay', tags: ['Villas', 'Resorts', 'Cabins'], area: 'Alibaug' },
  { name: 'Sawari Adda', was: 'Kaali Peeli Cabs', businessType: 'Ride', tags: ['Bike', 'Auto', 'Car'], area: 'Mumbai' },
  { name: 'Karigar Ghar', was: 'Haath Home Services', businessType: 'HomeService', tags: ['Cleaning', 'Repairs', 'Salon'], area: 'Andheri' },
].map((b) => ({
  _id: makeId(`business:${b.was || b.name}`),
  name: b.name,
  businessType: b.businessType,
  tags: b.tags,
  avgCostForTwo: b.avgCostForTwo,
  ...(b.hours && { hours: b.hours }),
  ...(b.seats && { seats: b.seats }),
  avgDeliveryTime: b.avgDeliveryTime,
  isVerified: true,
  rating: 0,
  numReviews: 0,
  location: { city: 'Mumbai', address: `${b.area}, Mumbai`, ...(AREAS[b.area] && { coordinates: { lat: AREAS[b.area][0], lng: AREAS[b.area][1] } }) },
}));

const businessId = (name) => { const _id = makeId(`business:${name}`); if (!BUSINESSES.some((b) => b._id === _id)) throw new Error(`No business called ${name}`); return _id; };

// name | category | price | brand | photos (comma separated) | description | details (key=value;...)
const SHOPPING = `
Over-ear wireless headphones|Electronics|7499|Dhvani|headphones|Closed-back headphones with 40 hours of battery and a folding steel band.|Battery=40 hours;Weight=250 g;Bluetooth=5.3
Everyday smartwatch|Electronics|5999|Samay|watch|Steps, sleep and heart rate on a bright face you can read in the sun.|Battery=7 days;Water resistance=5 ATM;Case=42 mm
6.1 inch smartphone, 128 GB|Electronics|24999|Tarang|phone|A compact phone with two days of light use and a camera that handles low light.|Storage=128 GB;Memory=8 GB;Screen=6.1 inch
Instant print camera|Electronics|8999|Chitra|instant|Press the button and hold the print a minute later. Takes standard square film.|Film=Square instant;Power=USB-C;Weight=430 g
Mirrorless camera with 35 mm lens|Electronics|58999|Chitra|camera|A quiet travel camera with one fast lens that covers most of what you see.|Sensor=24 MP;Lens=35 mm f/1.8;Video=4K
14 inch laptop, 16 GB|Computing|54999|Setu|laptop|Light enough for the local train, quick enough for a full day of work.|Memory=16 GB;Storage=512 GB SSD;Weight=1.3 kg
Creator laptop, 32 GB|Computing|112999|Setu|ultrabook|For editing video and building software without waiting on progress bars.|Memory=32 GB;Storage=1 TB SSD;Weight=1.6 kg
Low-profile wireless keyboard|Computing|3299|Kalam|keyboard|Full-size keys, quiet switches and three saved devices.|Layout=Full size;Battery=6 months;Connection=Bluetooth
Quiet wireless mouse|Computing|1299|Kalam|mouse|A medium-size mouse that clicks softly and tracks on glass.|Buttons=3;Battery=12 months;Connection=2.4 GHz
27 inch desk monitor|Computing|18999|Setu|monitor|A sharp matte panel on a height-adjustable stand.|Resolution=2560 x 1440;Refresh rate=75 Hz;Ports=HDMI, USB-C
Room speaker with voice control|Smart Home|4499|Dhvani|speaker|Fills a bedroom with sound and sets the timer while you cook.|Power=20 W;Connection=Wi-Fi;Height=15 cm
Adjustable desk lamp|Smart Home|2199|Diya|lamp|A weighted base, a long arm and three warmths of light.|Light=2700 to 5000 K;Power=9 W;Height=60 cm
Running shoes|Fashion|4299|Daud|sneaker|Cushioned daily trainers with a grippy sole for wet pavements.|Weight=240 g;Drop=8 mm;Upper=Knit mesh
Classic black sunglasses|Fashion|1799|Chhaya|sunglasses|Square frames with polarised lenses and spring hinges.|Protection=UV400;Lens=Polarised;Frame=Acetate
Heavyweight cotton T-shirt|Fashion|799|Kapaas|tshirt|A boxy cut in thick cotton that keeps its shape after washing.|Fabric=100% cotton;Weight=240 gsm;Fit=Relaxed
Leather biker jacket|Fashion|8999|Kapaas|jacket|Full-grain leather with a warm lining and pockets that hold a phone.|Material=Leather;Lining=Quilted;Care=Wipe clean
20 litre commuter backpack|Fashion|2499|Yatra|backpack|Laptop sleeve, bottle pocket and a base that stands up by itself.|Volume=20 L;Laptop=Up to 15 inch;Weight=700 g
Steel water bottle, 750 ml|Sports|899|Yatra|bottle|Keeps water cold through a full match day.|Volume=750 ml;Cold=24 hours;Material=Steel
Non-slip yoga mat|Sports|1499|Aasan|yogamat|Six millimetres of cushioning with a grip that holds in humid weather.|Thickness=6 mm;Length=183 cm;Material=Natural rubber
Leather cricket ball|Sports|649|Maidan|cricket|Four-piece ball with a raised seam, made for turf wickets.|Weight=156 g;Pieces=4;Cover=Leather
Barbell starter set, 40 kg|Sports|6999|Maidan|gym|A bar, plates and collars to begin lifting at home.|Total weight=40 kg;Bar=150 cm;Plates=Rubber coated
`;

const FOOD = `
Double cheese smash burger|Burger|329|Dockyard Kitchen|burger|Two crisp-edged patties, cheddar, pickles and burger sauce in a toasted bun.|veg=0;Ingredients=Chicken patty,Cheddar,Pickles,Lettuce,Sesame bun;Minutes=18
Paneer tikka burger|Burger|279|Dockyard Kitchen|burger|Charred paneer with mint chutney and pickled onion.|veg=1;Ingredients=Paneer,Mint chutney,Pickled onion,Sesame bun;Minutes=18
Farmhouse pizza|Pizza|449|Dockyard Kitchen|pizza2|Tomato, basil and vegetables on a base proved overnight.|veg=1;Ingredients=Mozzarella,Tomato,Basil,Capsicum,Olives;Minutes=22
Smoked chicken pizza|Pizza|529|Dockyard Kitchen|pizza|Smoked chicken, red onion and chilli flakes.|veg=0;Ingredients=Mozzarella,Smoked chicken,Red onion,Chilli flakes;Minutes=22
Salmon sushi platter, 12 pieces|Sushi|749|Dockyard Kitchen|sushi|Rolled to order, with wasabi, ginger and soy.|veg=0;Ingredients=Salmon,Sushi rice,Nori,Cucumber,Sesame;Minutes=30
Avocado sushi platter, 12 pieces|Sushi|599|Dockyard Kitchen|sushi|A vegetarian platter with avocado, cucumber and carrot.|veg=1;Ingredients=Avocado,Sushi rice,Nori,Cucumber,Carrot;Minutes=30
Chicken dum biryani|Indian|389|Matunga Mess|biryani|Long-grain rice and marinated chicken, sealed and slow-cooked. Comes with raita.|veg=0;Ingredients=Basmati rice,Chicken,Saffron,Fried onion,Mint;Minutes=35
Butter chicken with naan|Indian|419|Matunga Mess|butterchicken|Tandoor-cooked chicken in a tomato and butter gravy, with two naan.|veg=0;Ingredients=Chicken,Tomato,Butter,Cream,Fenugreek;Minutes=30
Masala dosa|Indian|149|Matunga Mess|dosa|A crisp rice crepe around spiced potato, with sambar and two chutneys.|veg=1;Ingredients=Rice batter,Potato,Mustard seed,Curry leaf,Coconut;Minutes=15
Maharashtrian veg thali|Indian|249|Matunga Mess|thali|Two vegetables, dal, rice, chapati, salad and something sweet.|veg=1;Ingredients=Dal,Rice,Chapati,Seasonal vegetables,Curd;Minutes=20
Punjabi samosa, 4 pieces|Indian|99|Matunga Mess|samosa|Fried to order and packed with tamarind chutney.|veg=1;Ingredients=Potato,Peas,Cumin,Wheat flour,Tamarind;Minutes=12
Paneer and chana curry set|Indian|329|Matunga Mess|curry|Two bowls of curry to share, with jeera rice.|veg=1;Ingredients=Paneer,Chickpeas,Tomato,Cumin,Coriander;Minutes=28
Penne arrabbiata|Italian|299|Dockyard Kitchen|pasta|Penne in a sharp tomato and chilli sauce.|veg=1;Ingredients=Penne,Tomato,Garlic,Chilli,Parsley;Minutes=20
Pesto farfalle|Italian|339|Dockyard Kitchen|pesto|Basil pesto, cherry tomatoes and shaved hard cheese.|veg=1;Ingredients=Farfalle,Basil,Cashew,Cherry tomato,Hard cheese;Minutes=20
Loaded veg tacos, 3 pieces|Mexican|269|Dockyard Kitchen|tacos|Spiced beans, slaw and lime on soft tortillas.|veg=1;Ingredients=Corn tortilla,Black beans,Cabbage,Lime,Coriander;Minutes=16
Rainbow salad bowl|Salads|259|Dockyard Kitchen|salad|Avocado, chickpeas, beetroot and greens with a lemon dressing.|veg=1;Ingredients=Avocado,Chickpeas,Beetroot,Spinach,Lemon;Minutes=12
Flat white|Drinks|179|Dockyard Kitchen|coffee|A double shot of Chikmagalur beans with steamed milk.|veg=1;Ingredients=Coffee,Milk;Minutes=8
Masala chai|Drinks|49|Matunga Mess|chai|Boiled with ginger and cardamom, the way it should be.|veg=1;Ingredients=Tea,Milk,Ginger,Cardamom;Minutes=8
Strawberry ice cream cone|Desserts|129|Dockyard Kitchen|icecream|Mahabaleshwar strawberries churned with cream.|veg=1;Ingredients=Strawberry,Milk,Cream,Sugar;Minutes=10
`;

const GROCERY = `
Robusta bananas, 1 dozen|Fruits|69|Crawford Greens|banana|Picked slightly green so they last the week.|Quantity=12;Origin=Jalgaon
Red apples, 1 kg|Fruits|189|Crawford Greens|apple|Crisp, sweet and good for lunch boxes.|Quantity=1 kg;Origin=Himachal
Nagpur oranges, 1 kg|Fruits|119|Crawford Greens|orange|Loose-skinned and juicy.|Quantity=1 kg;Origin=Nagpur
Alphonso mangoes, 1 kg|Fruits|449|Crawford Greens|mango|Ripened in hay, never with carbide.|Quantity=1 kg;Origin=Ratnagiri
Vine tomatoes, 500 g|Vegetables|39|Crawford Greens|tomato|Firm enough for salad, ripe enough for gravy.|Quantity=500 g;Origin=Nashik
Potatoes, 1 kg|Vegetables|35|Crawford Greens|potato|All-purpose potatoes, brushed clean.|Quantity=1 kg;Origin=Pune
Baby spinach, 250 g|Vegetables|45|Crawford Greens|spinach|Washed twice and ready for the pan.|Quantity=250 g;Origin=Nashik
Carrots, 500 g|Vegetables|42|Crawford Greens|carrot|Sweet winter carrots with the tops trimmed.|Quantity=500 g;Origin=Ooty
Red onions, 1 kg|Vegetables|38|Crawford Greens|onion|Dry-skinned onions that store well.|Quantity=1 kg;Origin=Lasalgaon
Whole milk, 1 litre|Dairy|68|Gokul Farm|milk|Pasteurised, not homogenised, so the cream rises.|Quantity=1 L;Storage=Chilled
Aged farm cheese, 200 g|Dairy|325|Gokul Farm|cheese|A firm, nutty cheese aged for six months.|Quantity=200 g;Storage=Chilled
Free-range eggs, 6 pieces|Dairy|84|Gokul Farm|eggs|Brown eggs from hens that see daylight.|Quantity=6;Storage=Cool and dry
Strawberry yoghurt, 2 cups|Dairy|110|Gokul Farm|yoghurt|Set yoghurt over crushed strawberries.|Quantity=2 x 120 g;Storage=Chilled
Country sourdough loaf|Bakery|160|Poi Bakery|bread|Baked every morning with a thick, dark crust.|Quantity=500 g;Storage=Eat within 3 days
Choc-chip cookies, 200 g|Snacks|149|Poi Bakery|cookies|Crisp edges, soft middles and dark chocolate.|Quantity=200 g;Storage=Airtight
Assorted chips, party pack|Snacks|199|Tikha|chips|Eight small bags, four flavours.|Quantity=8 x 30 g;Storage=Cool and dry
California almonds, 250 g|Snacks|275|Crawford Greens|almond|Unsalted, unroasted and good for soaking.|Quantity=250 g;Storage=Airtight
Kolam rice, 5 kg|Staples|399|Crawford Greens|rice|Everyday short-grain rice from last year's harvest.|Quantity=5 kg;Origin=Maharashtra
Orange juice, 1 litre|Drinks|140|Crawford Greens|juice|Pressed this morning with nothing added.|Quantity=1 L;Storage=Chilled
Lemon iced tea, 500 ml|Drinks|90|Crawford Greens|icetea|Black tea with lime and a little sugar.|Quantity=500 ml;Storage=Chilled
`;

const PHARMACY = `
Paracetamol 500 mg, 15 tablets|Medicine|28|Arogya|pills|For fever and mild pain. Read the label and do not exceed the stated dose.|Form=Tablet;Pack=15;Prescription=Not needed
Antacid tablets, 10 pack|Medicine|42|Arogya|blister|Chewable tablets for acidity after a heavy meal.|Form=Chewable;Pack=10;Prescription=Not needed
Cetirizine 10 mg, 10 tablets|Medicine|35|Arogya|pills|For sneezing and seasonal allergies. May cause drowsiness.|Form=Tablet;Pack=10;Prescription=Not needed
Multivitamin capsules, 60 pack|Wellness|549|Poshan|capsules|One a day with food. A supplement, not a replacement for meals.|Form=Capsule;Pack=60;Diet=Vegetarian
Whey protein, 1 kg|Wellness|2199|Poshan|powder|Unflavoured whey with 24 g of protein in each scoop.|Form=Powder;Quantity=1 kg;Protein=24 g per serving
Amoxicillin 500 mg, 10 capsules|Medicine|96|Arogya|capsules|An antibiotic. Take it only for the illness it was prescribed for, and finish the course.|Form=Capsule;Pack=10;Prescription=Needed
Metformin 500 mg, 20 tablets|Medicine|58|Arogya|blister|For type 2 diabetes, taken with food as your doctor told you.|Form=Tablet;Pack=20;Prescription=Needed
Vitamin D3, 8 capsules|Wellness|120|Poshan|capsules|Weekly capsules. Ask your doctor whether you need them.|Form=Capsule;Pack=8;Diet=Vegetarian
Daily face moisturiser, 50 g|Personal Care|399|Nirmal|skincare|A light cream that sinks in quickly and has no perfume.|Quantity=50 g;Skin=All types
Overnight repair cream, 75 ml|Personal Care|649|Nirmal|cream|A thicker cream for dry skin, used at night.|Quantity=75 ml;Skin=Dry
Bamboo toothbrushes, 4 pack|Personal Care|249|Nirmal|toothbrush|Soft bristles on handles you can compost.|Pack=4;Bristles=Soft
3-ply face masks, 50 pack|Personal Care|199|Arogya|mask|Disposable masks with soft ear loops.|Pack=50;Layers=3
Dual-head stethoscope|Devices|1299|Arogya|stethoscope|For students and home nurses. Includes spare ear tips.|Tube=56 cm;Head=Stainless steel
Home first-aid kit|Devices|599|Arogya|kit|Bandages, antiseptic, tape and scissors in one pouch.|Pieces=42;Case=Zip pouch
Nirog paracetamol 500 mg, 10 tablets|Medicine|12|Nirog|blister|For fever and mild pain. Read the label and do not exceed the stated dose.|Form=Tablet;Pack=10;Prescription=Not needed
Nirog cetirizine 10 mg, 10 tablets|Medicine|18|Nirog|blister|For sneezing and seasonal allergies. May cause drowsiness.|Form=Tablet;Pack=10;Prescription=Not needed
Nirog metformin 500 mg, 20 tablets|Medicine|34|Nirog|pills|For type 2 diabetes, taken with food as your doctor told you.|Form=Tablet;Pack=20;Prescription=Needed
`;

const STAY = `
Alibaug pool resort|Resorts|8900|Konkan Stays|pool,suite1,room|Thatched cottages around a pool, ten minutes from Varsoli beach.|Guests=3;Rooms=6;AC=1;Place=Alibaug;Amenities=Pool,Breakfast,Wi-Fi,Parking,Restaurant
Lagoon resort, Goa|Resorts|12400|Konkan Stays|lagoon,suite2,pool|Rooms that open straight onto the water, close to Palolem.|Guests=4;Rooms=5;AC=1;Place=South Goa;Amenities=Pool,Spa,Breakfast,Wi-Fi,Bar
Hillside overwater retreat|Resorts|15900|Konkan Stays|overwater,bedroom,suite3|Quiet cottages above a green lagoon.|Guests=2;Rooms=4;AC=1;Place=Andamans;Amenities=Lagoon,Breakfast,Kayaks,Wi-Fi
Harbour-view suite|Suites|9800|Konkan Stays|suite1,bedroom,room|A long room with windows on two sides and a view of the harbour.|Guests=2;Rooms=3;AC=1;Place=Colaba, Mumbai;Amenities=Harbour view,Wi-Fi,Bathtub,Room service
Courtyard suite, Jaipur|Suites|6200|Konkan Stays|suite2,suite3,room|Carved wood, warm light and a private courtyard.|Guests=2;Rooms=4;AC=1;Place=Jaipur;Amenities=Courtyard,Breakfast,Wi-Fi,Airport pickup
Heritage suite, Kolkata|Suites|5400|Konkan Stays|suite3,bedroom,flat|High ceilings and a sitting room in a restored townhouse.|Guests=3;Rooms=3;AC=1;Place=Kolkata;Amenities=Library,Breakfast,Wi-Fi
Business room near BKC|Rooms|4300|Konkan Stays|room,bedroom,flat|A calm room with a proper desk, five minutes from the office district.|Guests=2;Rooms=12;AC=1;Place=Bandra, Mumbai;Amenities=Desk,Wi-Fi,Gym,Breakfast
Studio flat, Indiranagar|Rooms|3100|Konkan Stays|flat,bedroom,room|A bright studio with a kitchen, on a tree-lined street.|Guests=2;Rooms=5;AC=0;Place=Bengaluru;Amenities=Kitchen,Wi-Fi,Washing machine
Garden bedroom, Pune|Rooms|2400|Konkan Stays|bedroom,flat,room|A simple double room in a family home with a garden.|Guests=2;Rooms=2;AC=0;Place=Pune;Amenities=Garden,Wi-Fi,Home-cooked meals
Palm villa with pool|Villas|18500|Konkan Stays|villa1,pool,bedroom|Four bedrooms around a blue pool. Bring the whole family.|Guests=8;Rooms=1;AC=1;Place=North Goa;Amenities=Private pool,Kitchen,Wi-Fi,Parking,Caretaker
Glass villa, Lonavala|Villas|22000|Konkan Stays|villa2,villa3,suite1|Clean lines, a long pool and mist in the evenings.|Guests=8;Rooms=1;AC=1;Place=Lonavala;Amenities=Private pool,Kitchen,Wi-Fi,Barbecue,Parking
White villa, Alibaug|Villas|16800|Konkan Stays|villa3,villa1,bedroom|A courtyard villa with a lawn that runs to the pool.|Guests=6;Rooms=1;AC=1;Place=Alibaug;Amenities=Private pool,Lawn,Wi-Fi,Caretaker
Forest cabin, Coorg|Cabins|3900|Konkan Stays|cabin1,bedroom,cabin2|A timber cabin among coffee plants. Mobile signal is patchy.|Guests=3;Rooms=3;AC=0;Place=Coorg;Amenities=Fireplace,Breakfast,Trails
Snow cabin, Manali|Cabins|5200|Konkan Stays|cabin2,cabin1,bedroom|A log cabin by the lake with heating in every room.|Guests=4;Rooms=2;AC=0;Place=Manali;Amenities=Heating,Fireplace,Kitchen,Parking
Red hut on the hill|Cabins|2800|Konkan Stays|cabin3,cabin1,bedroom|One room, one stove and an enormous view.|Guests=2;Rooms=1;AC=0;Place=Spiti;Amenities=Stove,Meals,Stargazing
Kerala houseboat|Houseboats|7600|Konkan Stays|houseboat,overwater,bedroom|A night on the backwaters with a cook on board.|Guests=4;Rooms=2;AC=1;Place=Alappuzha;Amenities=All meals,Crew,Sun deck
`;

// Rides: price is the base fare; perKm is added for the distance.
const RIDE = `
Bike|Bike|20|Kaali Peeli Cabs|bike|One seat, helmet included. The quickest way through traffic.|Seats=1;perKm=7;AC=0;Eta=3
Auto|Auto|30|Kaali Peeli Cabs|electric|A three-wheeler for short hops, up to three people.|Seats=3;perKm=12;AC=0;Eta=4
Mini|Mini|50|Kaali Peeli Cabs|hatchback|A small air-conditioned hatchback for four.|Seats=4;perKm=15;AC=1;Eta=5
Sedan|Sedan|70|Kaali Peeli Cabs|sedan|More legroom and space for two suitcases.|Seats=4;perKm=19;AC=1;Eta=6
Electric|Electric|80|Kaali Peeli Cabs|electric|A quiet electric car with no tailpipe.|Seats=4;perKm=18;AC=1;Eta=8
SUV|SUV|110|Kaali Peeli Cabs|suv|Six seats for families and airport runs.|Seats=6;perKm=25;AC=1;Eta=9
`;

const HOME = `
Full home cleaning|Cleaning|1999|Haath Home Services|clean1|Two cleaners cover every room, the kitchen and the bathrooms.|Duration=4 hours;Team=2 people;Warranty=Free redo within 48 hours
Bathroom deep clean|Cleaning|549|Haath Home Services|clean2|Descaling, tile scrubbing and disinfecting for one bathroom.|Duration=1 hour;Team=1 person;Warranty=Free redo within 48 hours
Kitchen deep clean|Cleaning|1299|Haath Home Services|clean2|Chimney exterior, hob, cabinets and tiles, degreased.|Duration=3 hours;Team=2 people;Warranty=Free redo within 48 hours
Tap and mixer repair|Plumbing|249|Haath Home Services|tap|Fixes drips and stiff handles. Spare parts are billed at cost.|Duration=45 minutes;Team=1 person;Warranty=30 days
Pipe leak repair|Plumbing|499|Haath Home Services|pipes|Finds the leak, seals or replaces the joint and tests it.|Duration=1.5 hours;Team=1 person;Warranty=30 days
Switchboard and socket repair|Electrical|199|Haath Home Services|panel|Replaces faulty switches and sockets and checks the earthing.|Duration=30 minutes;Team=1 person;Warranty=30 days
Full home wiring check|Electrical|899|Haath Home Services|wiring|Tests every circuit and gives you a written list of what to fix.|Duration=2 hours;Team=1 person;Warranty=Written report
AC service and gas check|AC Repair|599|Haath Home Services|panel|Filter and coil cleaning, drainage and a gas pressure check.|Duration=1 hour;Team=1 person;Warranty=30 days
AC installation|AC Repair|1499|Haath Home Services|drill|Mounts a split AC, up to three metres of piping included.|Duration=2.5 hours;Team=2 people;Warranty=90 days
Haircut and styling at home|Salon|699|Haath Home Services|salon2|A stylist comes to you with a full kit and cleans up after.|Duration=1 hour;Team=1 person;Hygiene=Single-use kit
Bridal make-up trial|Salon|2499|Haath Home Services|salon1|A two-hour trial with a senior artist.|Duration=2 hours;Team=1 person;Hygiene=Single-use kit
Back and shoulder massage|Salon|1199|Haath Home Services|spa|Sixty minutes with a certified therapist.|Duration=1 hour;Team=1 person;Hygiene=Fresh linen
One-wall repaint|Repair|2799|Haath Home Services|paint|Filling, sanding and two coats, with the furniture covered.|Duration=5 hours;Team=2 people;Warranty=1 year
Furniture assembly|Repair|399|Haath Home Services|drill|Beds, desks and shelves put together and levelled.|Duration=1 hour;Team=1 person;Warranty=7 days
`;

const parseDetails = (text = '') =>
  Object.fromEntries(
    text
      .split(';')
      .filter(Boolean)
      .map((pair) => {
        const at = pair.indexOf('=');
        return [pair.slice(0, at), pair.slice(at + 1)];
      }),
  );

const parseRows = (text, serviceType) =>
  text
    .trim()
    .split('\n')
    .map((line, index) => {
      const [name, category, price, brand, photos, description, rawDetails] = line.split('|');
      return { name, category, price: Number(price), brand, photos: photos.split(','), description, details: parseDetails(rawDetails), serviceType, index };
    });

const HUB_BUSINESS = {
  Shopping: 'Harbour Goods', Grocery: 'Crawford Greens', Pharmacy: 'Lotus Pharmacy', Stay: 'Konkan Stays',
  Ride: 'Kaali Peeli Cabs', HomeService: 'Haath Home Services',
};

const DELIVERY = { Shopping: '1 to 2 days', Grocery: '12 mins', Pharmacy: '30 mins', Stay: 'Instant confirmation', HomeService: 'Next available slot' };

const SIZES = { name: 'Size', values: ['S', 'M', 'L', 'XL'] };
const PIZZA = { name: 'Size', values: ['Medium', 'Large'], add: [0, 160] };
const SPICE = { name: 'Spice', values: ['Mild', 'Medium', 'Hot'] };
/** Smaller amounts cost a little more for their weight. */
const weights = (price) => [{ name: 'Weight', values: ['1 kg', '500 g', '250 g'], add: [0, Math.round(price * 0.52) - price, Math.round(price * 0.28) - price] }];
const CHOICES = {
  'Running shoes': [{ name: 'Size', values: ['UK 6', 'UK 7', 'UK 8', 'UK 9', 'UK 10'] }],
  'Heavyweight cotton T-shirt': [SIZES, { name: 'Colour', values: ['White', 'Black', 'Navy', 'Sand'] }],
  'Leather biker jacket': [SIZES],
  '20 litre commuter backpack': [{ name: 'Colour', values: ['Navy', 'Olive', 'Charcoal'] }],
  'Farmhouse pizza': [PIZZA, SPICE],
  'Smoked chicken pizza': [PIZZA, SPICE],
  'Double cheese smash burger': [{ name: 'Patties', values: ['Double', 'Triple'], add: [0, 90] }, { name: 'Side', values: ['No side', 'Fries', 'Salad'], add: [0, 79, 99] }],
  'Paneer tikka burger': [{ name: 'Side', values: ['No side', 'Fries', 'Salad'], add: [0, 79, 99] }],
  'Chicken dum biryani': [{ name: 'Portion', values: ['For one', 'For two'], add: [0, 310] }, SPICE],
  'Butter chicken with naan': [{ name: 'Naan', values: ['Two', 'Four'], add: [0, 60] }, SPICE],
  'Masala chai': [{ name: 'Sugar', values: ['Regular', 'Less', 'None'] }],
  'Flat white': [{ name: 'Milk', values: ['Dairy', 'Oat'], add: [0, 40] }],
  'Non-slip yoga mat': [{ name: 'Colour', values: ['Teal', 'Plum', 'Graphite'] }],
};

const OFFERS = [
  { code: 'FRESH10', text: '10% off groceries over ₹300, up to ₹150', percent: 10, maxOff: 150, minSpend: 300, serviceType: 'Grocery' },
  { code: 'DINNER20', text: '20% off dinner over ₹400, up to ₹120', percent: 20, maxOff: 120, minSpend: 400, serviceType: 'Food' },
  { code: 'HARBOUR15', text: '15% off shopping over ₹2,000, up to ₹750', percent: 15, maxOff: 750, minSpend: 2000, serviceType: 'Shopping' },
  { code: 'WELL10', text: '10% off health items over ₹300, up to ₹100', percent: 10, maxOff: 100, minSpend: 300, serviceType: 'Pharmacy' },
  { code: 'RIDE15', text: '15% off a ride over ₹100, up to ₹60', percent: 15, maxOff: 60, minSpend: 100, serviceType: 'Ride' },
  { code: 'STAY10', text: '10% off a stay over ₹3,000, up to ₹800', percent: 10, maxOff: 800, minSpend: 3000, serviceType: 'Stay' },
  { code: 'FIXIT50', text: '10% off home help over ₹300, up to ₹150', percent: 10, maxOff: 150, minSpend: 300, serviceType: 'HomeService' },
].map((offer) => ({ ...offer, _id: makeId(`offer:${offer.code}`) }));

// What the ingredients of the sample dishes can set off.
const ALLERGENS = { Cheddar: ['Milk'], Mozzarella: ['Milk'], Paneer: ['Milk'], Butter: ['Milk'], Cream: ['Milk'], Curd: ['Milk'], Milk: ['Milk'], 'Hard cheese': ['Milk'], 'Sesame bun': ['Gluten', 'Sesame'], Sesame: ['Sesame'], Salmon: ['Fish'], Chapati: ['Gluten'], 'Wheat flour': ['Gluten'], Penne: ['Gluten'], Farfalle: ['Gluten'], Cashew: ['Nuts'], 'Mustard seed': ['Mustard'] };
// In the dish, though its ingredients do not say so: a base, a naan, a cone, a dip.
const ALSO = { Pizza: ['Gluten'], 'Butter chicken with naan': ['Gluten'], 'Strawberry ice cream cone': ['Gluten'], Sushi: ['Soy'] };
const allergensIn = (row, ingredients) => [...new Set([...ingredients.flatMap((name) => ALLERGENS[name] || []), ...(ALSO[row.category] || ALSO[row.name] || [])])].sort();

// Short cautions, never a dose. A pharmacist should check them before anything real is sold.
const SAFETY = {
  'Paracetamol 500 mg, 15 tablets': { notes: ['Do not take it with anything else that contains paracetamol, such as many cold and flu medicines.', 'Ask a doctor first if you have liver or kidney problems.'], source: 'https://www.nhs.uk/medicines/paracetamol-for-adults/' },
  'Cetirizine 10 mg, 10 tablets': { notes: ['It makes some people sleepy. Do not drive until you know how it affects you.', 'Ask a doctor first if you have kidney problems.'], source: 'https://www.nhs.uk/medicines/cetirizine/' },
  'Amoxicillin 500 mg, 10 capsules': { notes: ['Never take it if you are allergic to penicillin.', 'Finish the course your doctor gave you, even if you feel better.', 'It does not work against colds or flu.'], source: 'https://www.nhs.uk/medicines/amoxicillin/' },
  'Metformin 500 mg, 20 tablets': { notes: ['Tell your doctor if you have liver or kidney problems, or a severe infection.', 'Avoid drinking a lot of alcohol while taking it.', 'Tell your doctor about your other medicines.'], source: 'https://www.nhs.uk/medicines/metformin/' },
};

// The same medicine from another maker has the same caution.
SAFETY['Nirog paracetamol 500 mg, 10 tablets'] = SAFETY['Paracetamol 500 mg, 15 tablets'];
SAFETY['Nirog cetirizine 10 mg, 10 tablets'] = SAFETY['Cetirizine 10 mg, 10 tablets'];
SAFETY['Nirog metformin 500 mg, 20 tablets'] = SAFETY['Metformin 500 mg, 20 tablets'];

/** "Nirog paracetamol 500 mg, 10 tablets" holds 10 of "paracetamol 500 mg tablets". */
const ingredient = ({ name, category }) => {
  const [, salt, units, form] = (category === 'Medicine' && /^(?:Nirog )?(.+ \d+ mg), (\d+) (\w+)$/.exec(name)) || [];
  return salt && { salt: `${salt.toLowerCase()} ${form}`, units: Number(units) };
};

// Calories and grams of protein in one serving. Estimates, so the site says "about".
const NUTRITION = {
  'Double cheese smash burger': [850, 42], 'Paneer tikka burger': [620, 24], 'Farmhouse pizza': [900, 34], 'Smoked chicken pizza': [980, 48],
  'Salmon sushi platter, 12 pieces': [560, 28], 'Avocado sushi platter, 12 pieces': [480, 11], 'Chicken dum biryani': [780, 36], 'Butter chicken with naan': [920, 44],
  'Masala dosa': [390, 9], 'Maharashtrian veg thali': [720, 22], 'Punjabi samosa, 4 pieces': [560, 10], 'Paneer and chana curry set': [680, 30],
  'Penne arrabbiata': [520, 15], 'Pesto farfalle': [640, 19], 'Loaded veg tacos, 3 pieces': [460, 14], 'Rainbow salad bowl': [380, 13],
  'Flat white': [130, 7], 'Masala chai': [90, 3], 'Strawberry ice cream cone': [220, 4],
};

// About where each stay is.
const SPOTS = {
  'Alibaug pool resort': [18.612, 72.881], 'Lagoon resort, Goa': [15.01, 74.023], 'Hillside overwater retreat': [11.98, 92.99], 'Harbour-view suite': [18.907, 72.815],
  'Courtyard suite, Jaipur': [26.912, 75.787], 'Heritage suite, Kolkata': [22.573, 88.364], 'Business room near BKC': [19.06, 72.866], 'Studio flat, Indiranagar': [12.978, 77.641],
  'Garden bedroom, Pune': [18.52, 73.857], 'Palm villa with pool': [15.55, 73.76], 'Glass villa, Lonavala': [18.755, 73.406], 'White villa, Alibaug': [18.655, 72.872],
  'Forest cabin, Coorg': [12.424, 75.738], 'Snow cabin, Manali': [32.243, 77.189], 'Red hut on the hill': [32.228, 78.071], 'Kerala houseboat': [9.498, 76.339],
};
/** Days from "30 days", "1 year" or "Free redo within 48 hours". */
const daysIn = (text = '') => {
  const [, count, unit] = /(\d+) (hour|day|year)/.exec(text) || [];
  return count && Math.round(Number(count) * { hour: 1 / 24, day: 1, year: 365 }[unit]);
};

const toProduct = (row) => {
  const { details, serviceType } = row;
  const business = serviceType === 'Food' ? row.brand : HUB_BUSINESS[serviceType];
  const base = {
    _id: makeId(`product:${serviceType}:${row.name}`),
    name: row.name,
    description: row.description,
    price: row.price,
    category: row.category,
    brand: row.brand,
    images: row.photos.map((key) => photo(PHOTOS[key])),
    serviceType,
    stock: 25 + ((row.index * 7) % 60),
    rating: 0,
    numReviews: 0,
    business: businessId(business),
    isBestSeller: row.index % 4 === 0,
    isActive: true,
    timeToDeliver: DELIVERY[serviceType],
    specifications: {},
    ...(CHOICES[row.name] && { choices: CHOICES[row.name] }),
    ...(serviceType === 'Grocery' && row.name.endsWith(', 1 kg') && { choices: weights(row.price) }),
    ...(SAFETY[row.name] && { safety: SAFETY[row.name] }),
    ...ingredient(row),
  };

  if (serviceType === 'Food') {
    base.isVeg = details.veg === '1';
    base.ingredients = details.Ingredients.split(',');
    base.allergens = allergensIn(row, base.ingredients);
    [base.kcal, base.protein] = NUTRITION[row.name];
    base.cookingTime = Number(details.Minutes);
    base.timeToDeliver = `${Number(details.Minutes) + 10} mins`;
  } else if (serviceType === 'Stay') {
    base.maxGuests = Number(details.Guests);
    base.stock = Number(details.Rooms);
    base.hasAC = details.AC === '1';
    base.place = details.Place;
    base.amenities = details.Amenities.split(',');
    base.at = { lat: SPOTS[row.name][0], lng: SPOTS[row.name][1] };
  } else if (serviceType === 'Ride') {
    base.perKm = Number(details.perKm);
    base.maxGuests = Number(details.Seats);
    base.hasAC = details.AC === '1';
    base.timeToDeliver = `${details.Eta} mins`;
  } else {
    base.specifications = details;
    if (daysIn(details.Warranty)) base.guaranteeDays = daysIn(details.Warranty);
    if (details.Prescription === 'Needed') base.needsPrescription = true;
  }
  return base;
};

const PRODUCTS = [
  ...parseRows(SHOPPING, 'Shopping'),
  ...parseRows(FOOD, 'Food'),
  ...parseRows(GROCERY, 'Grocery'),
  ...parseRows(PHARMACY, 'Pharmacy'),
  ...parseRows(STAY, 'Stay'),
  ...parseRows(RIDE, 'Ride'),
  ...parseRows(HOME, 'HomeService'),
].map(toProduct);

module.exports = { PRODUCTS, BUSINESSES, OFFERS, PHOTOS, makeId, photo };
