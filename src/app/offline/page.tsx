export const metadata = { title: "Offline" };

export default function Offline() {
  return (
    <div className="mx-auto max-w-md py-16 text-center">
      <p className="text-5xl">📶</p>
      <h1 className="mt-4 text-2xl font-bold">You&apos;re offline</h1>
      <p className="mt-2 text-stone-600">Check your connection and try again. Your cart is saved.</p>
    </div>
  );
}
