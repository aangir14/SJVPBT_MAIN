import { requireUser } from "@/lib/auth";
import { listUsers, manageUserAction } from "@/server/users";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

function Role({ role = "staff" }: { role?: string }) {
  return (
    <select
      name="role"
      aria-label="Role"
      className="rounded-md border p-2"
      defaultValue={role}
    >
      <option value="staff">Staff</option>
      <option value="admin">Admin</option>
    </select>
  );
}

function TemporaryPassword() {
  return (
    <Input
      name="password"
      type="password"
      minLength={10}
      maxLength={256}
      required
      autoComplete="new-password"
      placeholder="Temporary password"
      aria-label="Temporary password"
    />
  );
}

export default async function Users({
  searchParams,
}: PageProps<"/admin/users">) {
  const actor = await requireUser("users", true);
  const users = await listUsers();
  const { error } = await searchParams;
  return (
    <section className="space-y-5">
      <h1 className="text-2xl font-semibold">Users</h1>
      <p className="text-sm">
        Use an uncommon temporary password of at least 10 characters, different
        from the username. The user must replace it at sign-in.
      </p>
      {error && (
        <p role="alert" className="text-destructive">
          {error === "password"
            ? "Choose a stronger password."
            : error === "duplicate"
              ? "That username is taken."
              : "Check the account details."}
        </p>
      )}
      <form
        action={manageUserAction}
        className="grid gap-3 sm:grid-cols-5 rounded-lg border bg-card p-4"
      >
        <Input
          name="username"
          placeholder="Username"
          aria-label="Username"
          maxLength={64}
          required
        />
        <Input
          name="displayName"
          placeholder="Display name"
          aria-label="Display name"
          maxLength={120}
          required
        />
        <TemporaryPassword />
        <Role />
        <Button name="action" value="create">
          Create user
        </Button>
      </form>
      {users.map((user) => (
        <article
          key={user.id}
          className="rounded-lg border bg-card p-4 space-y-3"
        >
          <h2 className="font-medium">
            {user.displayName} (@{user.username}) · {user.role} ·{" "}
            {user.isActive ? "Active" : "Inactive"}
          </h2>
          {user.id !== actor.id && (
            <div className="flex flex-wrap gap-4">
              <form action={manageUserAction} className="flex gap-2">
                <input type="hidden" name="id" value={user.id} />
                <Role role={user.role} />
                <Button variant="outline" name="action" value="role_change">
                  Save role
                </Button>
                <Button
                  variant="outline"
                  name="action"
                  value={user.isActive ? "deactivate" : "reactivate"}
                >
                  {user.isActive ? "Deactivate" : "Reactivate"}
                </Button>
              </form>
              <form action={manageUserAction} className="flex gap-2">
                <input type="hidden" name="id" value={user.id} />
                <TemporaryPassword />
                <Button variant="outline" name="action" value="password_reset">
                  Reset password
                </Button>
              </form>
            </div>
          )}
        </article>
      ))}
    </section>
  );
}
