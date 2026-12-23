import { cookies } from "next/headers";
import { isLanguage, type Language } from "@/lib/i18n";

export function getRequestLanguage(): Language {
  const value = cookies().get("mtarena_language")?.value;
  return isLanguage(value) ? value : "en";
}
