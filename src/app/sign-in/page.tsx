import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { signIn } from "@/lib/auth/config";
import { Button } from "@/components/ui/button";

export default function SignInPage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-[#07090f] px-6 py-16 text-slate-100">
      <div className="w-full max-w-md space-y-6 rounded-xl border border-slate-800/90 bg-[#0d1324] p-8 shadow-lg">
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-blue-400">
            <ShieldCheck className="h-5 w-5" />
            <span className="text-sm font-semibold text-white">BugHunter AI</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-white">Sign in</h1>
          <p className="text-sm text-slate-400">
            Authenticate with GitHub to manage websites, launch autonomous scans, and
            approve repair pull requests.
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
            Continue with GitHub
          </Button>
        </form>

        <p className="text-center text-xs text-slate-400">
          New to BugHunter AI?{" "}
          <Link href="/register" className="text-blue-400 hover:underline">
            Create an account
          </Link>
        </p>
      </div>
    </main>
  );
}
