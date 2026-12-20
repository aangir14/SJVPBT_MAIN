import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { LoginForm } from "@/components/auth/login-form";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { APP_CONFIG } from "@/config/app";
import { getSession, cookieName } from "@/lib/auth/session";
import { cookies } from "next/headers";

export default async function LoginPage() {
  const existingUser = await getSession();
  if (existingUser) {
    redirect(
      existingUser.user.mustChangePassword ? "/change-password" : "/sites",
    );
  }
  if ((await cookies()).has(cookieName)) redirect("/api/session/expired");

  return (
    <div className="min-h-screen bg-muted/30 flex flex-col items-center justify-center px-4 py-12">
      <div className="w-full max-w-sm space-y-6">
        <div className="text-center space-y-1">
          <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
            {APP_CONFIG.organizationPlaceholder}
          </p>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            {APP_CONFIG.name}
          </h1>
        </div>

        <Card className="shadow-sm">
          <CardHeader className="space-y-1">
            <CardTitle className="text-lg">Staff Sign In</CardTitle>
            <CardDescription>
              Enter your assigned username and password to access the donation
              register.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <LoginForm />
          </CardContent>
        </Card>

        <div className="text-center">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to home
          </Link>
        </div>
      </div>
    </div>
  );
}
