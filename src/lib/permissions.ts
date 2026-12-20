import type { UserRole } from "@/config/app";

export interface AuthUser {
  id: number;
  username: string;
  displayName: string;
  role: UserRole;
  mustChangePassword: boolean;
}

export function isAdmin(user: Pick<AuthUser, "role">): boolean {
  return user.role === "admin";
}

export function canCreateSite(user: Pick<AuthUser, "role">): boolean {
  return isAdmin(user);
}

export function canEditSite(user: Pick<AuthUser, "role">): boolean {
  return isAdmin(user);
}

export function canDeleteSite(user: Pick<AuthUser, "role">): boolean {
  return isAdmin(user);
}

export function canCreateCategory(user: Pick<AuthUser, "role">): boolean {
  return isAdmin(user);
}

export function canEditCategory(user: Pick<AuthUser, "role">): boolean {
  return isAdmin(user);
}

export function canDeleteCategory(user: Pick<AuthUser, "role">): boolean {
  return isAdmin(user);
}

export function canManageDonorsAndPledges(
  user: Pick<AuthUser, "role">
): boolean {
  return user.role === "admin" || user.role === "staff";
}

export function canRecordPayment(user: Pick<AuthUser, "role">): boolean {
  return user.role === "admin" || user.role === "staff";
}

export function canVoidPayment(user: Pick<AuthUser, "role">): boolean {
  return isAdmin(user);
}

export function canSoftDelete(user: Pick<AuthUser, "role">): boolean {
  return isAdmin(user);
}

export function assertPermission(
  allowed: boolean,
  message = "You do not have permission to perform this action."
): void {
  if (!allowed) {
    throw new Error(message);
  }
}
