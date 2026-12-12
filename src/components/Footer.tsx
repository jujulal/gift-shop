import Link from "next/link";
import { BRAND } from "@/lib/config";

export function Footer() {
  return (
    <footer className="mt-16 border-t border-stone-200 bg-white">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-10 text-sm text-stone-600 sm:grid-cols-3">
        <div>
          <p className="text-lg font-bold text-brand-600">🎁 {BRAND.name}</p>
          <p className="mt-2">{BRAND.tagline}</p>
          <p className="mt-2">Pay securely by card or PayPal. Sellers are paid only after your gift is delivered.</p>
        </div>
        <div className="flex flex-col gap-2">
          <Link href="/products">All gifts</Link>
          <Link href="/register?type=seller">Sell on {BRAND.name}</Link>
          <Link href="/help">Help and complaints</Link>
        </div>
        <div>
          <p>Questions? {BRAND.supportEmail}</p>
          <p className="mt-2">© {BRAND.name}</p>
        </div>
      </div>
    </footer>
  );
}
