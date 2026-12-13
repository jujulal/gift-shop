/* Seeds demo data: admin, support, buyers, and sellers in Kathmandu and Pokhara. Run: npm run db:seed */
import path from "node:path";
import fs from "node:fs";
import bcrypt from "bcryptjs";
import { createDb } from "../src/db";
import * as s from "../src/db/schema";
import { slugify } from "../src/lib/validation";

const file = process.env.DATABASE_FILE ?? path.join(process.cwd(), "data", "app.db");
if (file !== ":memory:" && fs.existsSync(file) && !process.argv.includes("--force")) {
  console.log(`${file} already exists. Re-run with --force to wipe and reseed.`);
  process.exit(0);
}
for (const f of [file, `${file}-wal`, `${file}-shm`]) if (fs.existsSync(f)) fs.rmSync(f);
const db = createDb(file);
fs.mkdirSync(path.join(process.cwd(), "public", "seed"), { recursive: true });
const pw = bcrypt.hashSync("password123", 10);

const PALETTE = ["#e11d48", "#f59e0b", "#10b981", "#6366f1", "#ec4899", "#0ea5e9", "#84cc16", "#a855f7"];
function svg(title: string, emoji: string, i: number) {
  const name = `${slugify(title)}.svg`;
  const color = PALETTE[i % PALETTE.length];
  const body = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="800" viewBox="0 0 800 800"><rect width="800" height="800" fill="${color}"/><text x="400" y="420" font-size="300" text-anchor="middle" dominant-baseline="middle">${emoji}</text><text x="400" y="700" font-size="44" fill="#fff" text-anchor="middle" font-family="sans-serif">${title.replace(/&/g, "&amp;")}</text></svg>`;
  fs.writeFileSync(path.join(process.cwd(), "public", "seed", name), body);
  return `/seed/${name}`;
}

const [admin, support, buyer1, buyer2] = db
  .insert(s.users)
  .values([
    { email: "admin@mayabox.test", name: "Asha Admin", passwordHash: pw, role: "ADMIN" },
    { email: "support@mayabox.test", name: "Suman Support", passwordHash: pw, role: "SUPPORT" },
    { email: "buyer@mayabox.test", name: "Bina Thapa (Toronto)", passwordHash: pw, role: "BUYER", country: "CA", preferredCurrency: "CAD" },
    { email: "buyer2@mayabox.test", name: "Rajan KC (Sydney)", passwordHash: pw, role: "BUYER", country: "AU", preferredCurrency: "AUD" },
  ])
  .returning()
  .all();

type SeedProduct = { title: string; emoji: string; price: number; type: "LOCAL" | "ANYWHERE"; occasions: string[]; ship?: number; desc: string };
const sellers: { shop: string; email: string; owner: string; city: string; address: string; phone: string; areas: [string, number][]; products: SeedProduct[] }[] = [
  {
    shop: "Thamel Cake House",
    email: "cakes@mayabox.test",
    owner: "Hari Shrestha",
    city: "Kathmandu",
    address: "Thamel Marg, Kathmandu 44600",
    phone: "+9779801000001",
    areas: [["Kathmandu", 15000], ["Lalitpur", 20000], ["Bhaktapur", 25000]],
    products: [
      { title: "Black Forest Cake 1kg", emoji: "🎂", price: 180000, type: "LOCAL", occasions: ["birthday", "anniversary", "just-because"], desc: "Fresh cream, cherries and dark chocolate. Baked the morning of delivery." },
      { title: "Red Velvet Heart Cake", emoji: "❤️", price: 220000, type: "LOCAL", occasions: ["valentines", "anniversary"], desc: "Heart-shaped red velvet with cream cheese frosting." },
      { title: "Dashain Sel Roti & Sweets Box", emoji: "🍩", price: 150000, type: "LOCAL", occasions: ["dashain", "tihar"], desc: "Homemade sel roti, laddu, barfi and anarsa for the festival." },
    ],
  },
  {
    shop: "Kathmandu Flower Studio",
    email: "flowers@mayabox.test",
    owner: "Sita Maharjan",
    city: "Lalitpur",
    address: "Jhamsikhel, Lalitpur",
    phone: "+9779801000002",
    areas: [["Kathmandu", 10000], ["Lalitpur", 10000], ["Bhaktapur", 20000]],
    products: [
      { title: "Dozen Red Roses Bouquet", emoji: "🌹", price: 250000, type: "LOCAL", occasions: ["valentines", "anniversary", "birthday"], desc: "Twelve long-stem red roses wrapped with a handwritten card." },
      { title: "Mother's Day Lily Basket", emoji: "💐", price: 320000, type: "LOCAL", occasions: ["mothers-day", "get-well"], desc: "White lilies and gerberas in a bamboo basket." },
      { title: "Tihar Marigold Mala Set", emoji: "🌼", price: 90000, type: "LOCAL", occasions: ["tihar", "chhath"], desc: "Fresh sayapatri and makhamali garlands for Bhai Tika." },
    ],
  },
  {
    shop: "Pokhara Lakeside Gifts",
    email: "pokhara@mayabox.test",
    owner: "Bikash Gurung",
    city: "Pokhara",
    address: "Lakeside Road, Pokhara 33700",
    phone: "+9779801000003",
    areas: [["Pokhara", 12000]],
    products: [
      { title: "Lakeside Chocolate Cake", emoji: "🍫", price: 160000, type: "LOCAL", occasions: ["birthday", "just-because"], desc: "Rich chocolate cake from our Lakeside bakery." },
      { title: "Fewa Fruit Basket", emoji: "🧺", price: 200000, type: "LOCAL", occasions: ["get-well", "dashain", "fathers-day"], desc: "Seasonal fruits: apples, oranges, kiwi, pomegranate." },
      { title: "Teej Red Saree Gift Box", emoji: "👗", price: 450000, type: "LOCAL", occasions: ["teej", "wedding"], desc: "Red silk saree with pote and bangles for Teej." },
    ],
  },
  {
    shop: "Himalayan Handicraft Co.",
    email: "crafts@mayabox.test",
    owner: "Pemba Sherpa",
    city: "Kathmandu",
    address: "Boudha, Kathmandu",
    phone: "+9779801000004",
    areas: [["Kathmandu", 0]],
    products: [
      { title: "Pashmina Shawl", emoji: "🧣", price: 650000, type: "ANYWHERE", ship: 30000, occasions: ["mothers-day", "wedding", "teej", "just-because"], desc: "Hand-woven pure pashmina, delivered anywhere in Nepal." },
      { title: "Dhaka Topi & Muffler Set", emoji: "🎩", price: 180000, type: "ANYWHERE", ship: 25000, occasions: ["fathers-day", "dashain"], desc: "Palpali dhaka topi with a matching wool muffler." },
      { title: "Singing Bowl Gift Set", emoji: "🔔", price: 380000, type: "ANYWHERE", ship: 35000, occasions: ["new-baby", "just-because", "get-well"], desc: "Hand-hammered singing bowl with cushion and striker." },
      { title: "Ilam Tea Hamper", emoji: "🍵", price: 120000, type: "ANYWHERE", ship: 20000, occasions: ["fathers-day", "dashain", "tihar", "chhath"], desc: "Four Ilam orthodox teas in a lokta paper box." },
    ],
  },
];

let i = 0;
for (const sel of sellers) {
  const user = db.insert(s.users).values({ email: sel.email, name: sel.owner, passwordHash: pw, role: "SELLER", country: "NP", phone: sel.phone }).returning().get();
  const profile = db
    .insert(s.sellerProfiles)
    .values({
      userId: user.id,
      shopName: sel.shop,
      slug: slugify(sel.shop),
      description: `${sel.shop} delivers fresh gifts in ${sel.areas.map((a) => a[0]).join(", ")}.`,
      city: sel.city,
      address: sel.address,
      phone: sel.phone,
      panVatNumber: `60${1000000 + i}`,
      bankName: "Nabil Bank",
      bankAccountName: sel.owner,
      bankAccountNumber: `0101017${500000 + i}`,
      agreementAcceptedAt: new Date(),
      payoutVerifiedAt: new Date(),
      status: "APPROVED",
    })
    .returning()
    .get();
  db.insert(s.deliveryAreas).values(sel.areas.map(([city, feeNpr]) => ({ sellerId: profile.id, city, feeNpr }))).run();
  for (const p of sel.products) {
    const prod = db
      .insert(s.products)
      .values({
        sellerId: profile.id,
        title: p.title,
        slug: slugify(p.title),
        description: p.desc,
        priceNpr: p.price,
        stock: 25,
        listingType: p.type,
        shippingFeeNpr: p.ship ?? 0,
        occasions: p.occasions,
      })
      .returning()
      .get();
    db.insert(s.productMedia).values({ productId: prod.id, kind: "IMAGE", url: svg(p.title, p.emoji, i), position: 0 }).run();
    i++;
  }
}

// A pending seller for the admin approval queue.
const pendingUser = db.insert(s.users).values({ email: "newseller@mayabox.test", name: "Gita Rai", passwordHash: pw, role: "SELLER", country: "NP" }).returning().get();
db.insert(s.sellerProfiles)
  .values({ userId: pendingUser.id, shopName: "Dharan Sweets", slug: "dharan-sweets", city: "Dharan", address: "Bhanu Chowk, Dharan", phone: "+9779801000005", status: "PENDING" })
  .run();

console.log(`Seeded ${file}`);
console.log("Logins (password: password123):");
for (const u of [admin, support, buyer1, buyer2]) console.log(`  ${u.role.padEnd(8)} ${u.email}`);
for (const sel of sellers) console.log(`  SELLER   ${sel.email}`);
