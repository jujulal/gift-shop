import Link from "next/link";
import { getCurrentUser } from "@/lib/auth";
import { getCity, getCurrency } from "@/lib/prefs";
import { BRAND, CITIES } from "@/lib/config";
import { CURRENCIES } from "@/lib/money";
import { logout, setPreferences } from "@/app/actions/auth";
import { AutoSubmitSelect } from "./AutoSubmitSelect";
import { getCartCount } from "@/lib/cart";

export async function Header() {
  const [user, city, currency, cartCount] = await Promise.all([getCurrentUser(), getCity(), getCurrency(), getCartCount()]);
  const link = "rounded px-2 py-1 hover:bg-stone-100";
  return (
    <header className="sticky top-0 z-30 border-b border-stone-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-7xl items-center gap-3 px-4 py-3">
        <Link href="/" className="flex shrink-0 items-center gap-2 text-xl font-extrabold text-brand-600">
          <span aria-hidden>🎁</span>
          {BRAND.name}
        </Link>
        <form action="/products" className="hidden flex-1 md:block">
          <input name="q" placeholder="Search cakes, flowers, pashmina..." className="input" aria-label="Search gifts" />
        </form>
        <nav className="ml-auto flex items-center gap-1 text-sm sm:gap-2">
          {user?.role === "SELLER" && <Link className={link} href="/seller">My shop</Link>}
          {(user?.role === "SUPPORT" || user?.role === "ADMIN") && <Link className={link} href="/support">Support</Link>}
          {user?.role === "ADMIN" && <Link className={link} href="/admin">Admin</Link>}
          {user && <Link className={link} href="/orders">Orders</Link>}
          <Link href="/cart" className={`relative ${link}`} aria-label={`Cart, ${cartCount} items`}>
            🛒
            {cartCount > 0 && (
              <span className="absolute -right-1 -top-1 rounded-full bg-brand-600 px-1.5 text-[10px] font-bold text-white">{cartCount}</span>
            )}
          </Link>
          {user ? (
            <form action={logout}>
              <button className="rounded px-2 py-1 text-stone-600 hover:bg-stone-100" title={user.email}>Log out</button>
            </form>
          ) : (
            <Link className="btn-primary !py-1.5" href="/login">Sign in</Link>
          )}
        </nav>
      </div>
      <form action={setPreferences} className="border-t border-stone-100 bg-brand-50">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2 text-sm">
          <label className="flex items-center gap-2">
            <span className="text-stone-600">📍 Deliver to</span>
            <AutoSubmitSelect name="city" defaultValue={city ?? ""} className="rounded-md border border-stone-300 bg-white px-2 py-1" aria-label="Recipient city">
              <option value="">Any city</option>
              {CITIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </AutoSubmitSelect>
          </label>
          <label className="flex items-center gap-2">
            <span className="text-stone-600">Pay in</span>
            <AutoSubmitSelect name="currency" defaultValue={currency} className="rounded-md border border-stone-300 bg-white px-2 py-1" aria-label="Currency">
              {CURRENCIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </AutoSubmitSelect>
          </label>
          <noscript>
            <button className="btn-secondary !py-1">Apply</button>
          </noscript>
        </div>
      </form>
      <form action="/products" className="px-4 pb-3 md:hidden">
        <input name="q" placeholder="Search gifts..." className="input" aria-label="Search gifts" />
      </form>
    </header>
  );
}
