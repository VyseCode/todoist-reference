"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { api, ApiClientError } from "@/lib/api-client";
import { Button, Input } from "@/components/ui/primitives";
import { LogoMark } from "@/components/icons";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("demo@donezo.example.test");
  const [password, setPassword] = useState("Demo1234!");
  const [error, setError] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(undefined);
    try {
      await api.post("/api/auth/login", { email, password });
      router.push("/");
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Login failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-bg-rail px-4">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex items-center justify-center gap-2">
          <LogoMark size={32} />
          <span className="text-2xl font-bold tracking-tight text-text-primary">Donezo</span>
        </div>
        <div className="rounded-lg border border-border-subtle bg-bg-panel p-6 shadow-[var(--shadow-menu)]">
          <h1 className="mb-1 text-xl font-bold text-text-primary">Log in</h1>
          <p className="mb-5 text-sm text-text-secondary">Welcome back. Demo account is pre-filled.</p>
          <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-3" noValidate>
            <Input label="Email" name="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
            <Input label="Password" name="password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} error={error} required />
            <Button type="submit" size="lg" loading={busy} className="mt-1 w-full">Log in</Button>
          </form>
          <p className="mt-4 text-center text-sm text-text-secondary">
            New to Donezo?{" "}
            <Link href="/register" className="font-medium text-accent hover:underline">
              Create an account
            </Link>
          </p>
        </div>
        <p className="mt-4 text-center text-xs text-text-muted">
          Fictional reference app inspired by modern task managers. Not affiliated with any real product.
        </p>
      </div>
    </main>
  );
}
