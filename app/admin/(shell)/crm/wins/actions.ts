"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { ADMIN_AUTH_COOKIE, verifyAuthCookieValue } from "@/app/lib/admin-auth";
import { syncWins, saveWin } from "@/app/lib/wins/data";
import { validateWinInput } from "@/app/lib/wins/core";

// CRM Wins writes. Admin only: the middleware gates /admin and every action re-checks the signed cookie,
// as the other CRM actions do. Only crm_wins is written; Stripe and Meta are read-only.

async function isAdmin(): Promise<boolean> {
  const jar = await cookies();
  return verifyAuthCookieValue(jar.get(ADMIN_AUTH_COOKIE)?.value).catch(() => false);
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function refreshWins(): Promise<{ ok: true; sales: number; added: number } | { ok: false; error: string }> {
  if (!(await isAdmin())) return { ok: false, error: "Not signed in." };
  try {
    const r = await syncWins();
    revalidatePath("/admin/crm/wins");
    return { ok: true, ...r };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

export async function saveWinAction(id: string, raw: unknown): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!(await isAdmin())) return { ok: false, error: "Not signed in." };
  if (!UUID.test(id)) return { ok: false, error: "Bad id." };
  const v = validateWinInput(raw);
  if (!v.ok) return v;
  const r = await saveWin(id, v.value);
  if (r.ok) {
    revalidatePath("/admin/crm/wins");
    revalidatePath("/admin/crm", "layout");
  }
  return r;
}
