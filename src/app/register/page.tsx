import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { signIn } from "@/lib/auth/config";
import { Button } from "@/components/ui/button";

export default function RegisterPage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-[#07090f] px-6 py-16 text-slate-100">
      <div className="w-full max-w-md space-y-6 rounded-xl border border-slate-800/90 bg-[#0d1324] p-8 shadow-lg">
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-violet-400">
            <ShieldCheck className="h-5 w-5" />
            <span className="text-sm font-semibold text-white">BugHunter AI</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-white">
            Create your account
          </h1>
          <p className="text-sm text-slate-400">
            Start with GitHub OAuth to connect your repositories and run autonomous
            website quality audits.
          </p>
        </div>

        <form
          action={async () => {
            "use server";
            await signIn("github", { redirectTo: "/dashboard" });
          }}
        >
          <Button
            type="submit"
            className="w-full bg-blue-600 text-white hover:bg-blue-500"
          >
            Sign up with GitHub
          </Button>
        </form>

        <p className="text-center text-xs text-slate-400">
          Already have an account?{" "}
          <Link href="/sign-in" className="text-blue-400 hover:underline">
            Sign in
          </Link>
        </p>
      </div>
    </main>
  );
}
