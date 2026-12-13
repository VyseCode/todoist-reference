"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { api, ApiClientError } from "@/lib/api-client";
import { Button, Input } from "@/components/ui/primitives";
import { LogoMark } from "@/components/icons";

export default function RegisterPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(undefined);
    try {
      await api.post("/api/auth/register", { name, email, password });
      router.push("/");
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Registration failed");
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
          <h1 className="mb-1 text-xl font-bold text-text-primary">Create your account</h1>
          <p className="mb-5 text-sm text-text-secondary">Free forever for this demo. Password needs 8+ characters.</p>
          <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-3" noValidate>
            <Input label="Name" name="name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} required />
            <Input label="Email" name="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
            <Input label="Password" name="password" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} error={error} hint="At least 8 characters." required />
            <Button type="submit" size="lg" loading={busy} className="mt-1 w-full">Sign up</Button>
          </form>
          <p className="mt-4 text-center text-sm text-text-secondary">
            Already have an account?{" "}
            <Link href="/login" className="font-medium text-accent hover:underline">
              Log in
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
