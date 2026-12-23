import { cookies } from "next/headers";
import { getCurrentUser } from "@/lib/auth-session";
import { isLanguage, type Language } from "@/lib/i18n";

type LanguagePreference = { preferredLanguage?: unknown } | null;

/** Resolve the member preference first, then the request cookie, then English. */
export async function getRequestLanguage(member?: LanguagePreference): Promise<Language> {
  const user = member === undefined ? await getCurrentUser() : member;
  if (user && isLanguage(user.preferredLanguage)) return user.preferredLanguage;

  const cookieLanguage = cookies().get("mtarena_language")?.value;
  return isLanguage(cookieLanguage) ? cookieLanguage : "en";
}
