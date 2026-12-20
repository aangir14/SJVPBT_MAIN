import { requireUser } from "@/lib/auth";
import { changePasswordAction, logoutAction } from "@/server/auth";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

export default async function ChangePassword({
  searchParams,
}: PageProps<"/change-password">) {
  const user = await requireUser("account", true);
  const { error } = await searchParams;
  return (
    <main className="mx-auto my-16 max-w-sm space-y-4 px-4">
      <h1 className="text-xl font-semibold">
        Change password for {user.username}
      </h1>
      <p className="text-sm">
        Choose an uncommon password of at least 10 characters, different from
        your username and current password.
      </p>
      {error && (
        <p role="alert" className="text-destructive">
          {error === "weak"
            ? "Choose a different new password."
            : "Check your current password."}
        </p>
      )}
      <form action={changePasswordAction} className="space-y-4">
        <label>
          Current password
          <Input
            name="current"
            required
            autoComplete="current-password"
            maxLength={256}
            type="password"
          />
        </label>
        <label>
          New password
          <Input
            name="password"
            required
            autoComplete="new-password"
            type="password"
            minLength={10}
            maxLength={256}
          />
        </label>
        <Button>Change password</Button>
      </form>
      <form action={logoutAction}>
        <Button variant="outline">Sign out</Button>
      </form>
    </main>
  );
}
