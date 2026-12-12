import { LoginForm } from "@/components/AuthForms";

export const metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { next } = await searchParams;
  return (
    <div className="mx-auto max-w-md">
      <div className="card p-6 sm:p-8">
        <h1 className="mb-6 text-2xl font-bold">Sign in</h1>
        <LoginForm next={typeof next === "string" ? next : undefined} />
      </div>
      {process.env.NODE_ENV !== "production" && (
        <p className="mt-4 text-center text-xs text-stone-500">Demo: buyer@mayabox.test, cakes@mayabox.test, support@mayabox.test, admin@mayabox.test (password123)</p>
      )}
    </div>
  );
}
