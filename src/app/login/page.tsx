import { LoginForm } from "@/components/LoginForm";
import { authEnabled } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default function LoginPage() {
  return (
    <main className="mx-auto grid min-h-[70dvh] max-w-[440px] content-center px-5">
      <h1 className="display text-[24px]">Sign in</h1>
      {authEnabled() ? (
        <LoginForm />
      ) : (
        <p className="mt-3 text-mute">Set <code>APP_PASSWORD</code> and <code>AUTH_SECRET</code> in your environment to protect this board, then reload.</p>
      )}
    </main>
  );
}
