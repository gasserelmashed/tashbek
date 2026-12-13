"use server";

import { revalidatePath } from "next/cache";
import { serverClient } from "../supabase/server";
import { investorErrors, investorSchema, type InvestorErrors } from "../investor";
import { asLocale } from "../i18n";
import { allow } from "../rate-limit";

export type InvestorState = { ok?: boolean; errors?: InvestorErrors; message?: string } | null;

/** Save the founder's investor data (every field optional). One row per company, private to the owner and the platform team. */
export async function saveInvestorProfile(input: { locale: string; values: Record<string, unknown> }): Promise<InvestorState> {
  const locale = asLocale(input.locale);
  if (!(await allow("form"))) return { message: "errors.too_many_attempts" };
  const supabase = await serverClient();
  const { data: claims } = await supabase.auth.getClaims();
  const uid = claims?.claims?.sub as string | undefined;
  if (!uid) return { message: "errors.generic" };

  const parsed = investorSchema.safeParse(input.values);
  if (!parsed.success) return { errors: investorErrors(parsed.error) };

  const { data: company } = await supabase.from("companies").select("id,slug").eq("owner_id", uid).maybeSingle();
  if (!company) return { message: "errors.no_company" };

  const { error } = await supabase
    .from("company_investor_profiles")
    .upsert({ ...parsed.data, company_id: company.id }, { onConflict: "company_id" });
  if (error) return { message: "errors.save_failed" };

  revalidatePath(`/${locale}/settings/company/investors`);
  revalidatePath(`/${locale}/companies/${company.slug}`);
  revalidatePath(`/${locale}/dashboard`);
  return { ok: true };
}
