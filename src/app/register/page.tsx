import { RegisterForm } from "@/components/AuthForms";

export const metadata = { title: "Create account" };

export default async function RegisterPage({ searchParams }: PageProps<"/register">) {
  const { next, type } = await searchParams;
  return (
    <div className="mx-auto max-w-md">
      <div className="card p-6 sm:p-8">
        <h1 className="mb-6 text-2xl font-bold">Create your account</h1>
        <RegisterForm next={typeof next === "string" ? next : undefined} defaultType={type === "seller" ? "SELLER" : "BUYER"} />
      </div>
    </div>
  );
}
