import type { UserRole } from "@/config/app";

export interface AuthUser {
  id: number;
  username: string;
  displayName: string;
  role: UserRole;
  mustChangePassword: boolean;
}

const staff = ["account", "read", "donors", "pledges", "payments"] as const;
const admin = [
  ...staff,
  "sites",
  "categories",
  "void",
  "delete",
  "users",
  "audit",
  "export",
  "system",
] as const;
export type Permission = (typeof admin)[number];

export function allowed(role: string, permission: Permission) {
  const grants: readonly Permission[] =
    role === "admin" ? admin : role === "staff" ? staff : [];
  return grants.includes(permission);
}

function can(permission: Permission) {
  return (user: Pick<AuthUser, "role">) => allowed(user.role, permission);
}

export const canCreateSite = can("sites");
export const canEditSite = can("sites");
export const canDeleteSite = can("delete");
export const canCreateCategory = can("categories");
export const canEditCategory = can("categories");
export const canDeleteCategory = can("delete");
export const canVoidPayment = can("void");
export const canSoftDelete = can("delete");
