import { cookies } from "next/headers";
import { getDictionary, Locale } from "@/i18n/dictionaries";
import Link from "next/link";
import { PRICING_CONFIG } from "@/lib/pricing";

/**
 * Renders the localized site footer with navigation, direct booking, and
 * Airbnb alternative booking links.
 *
 * @returns Server-rendered footer element.
 */
export default async function Footer() {
  const cookieStore = await cookies();
  const ratesFlag = cookieStore.get("ff_rates")?.value;
  const showRates = ratesFlag !== "0";
  const locale = (cookieStore.get("NEXT_LOCALE")?.value as Locale) || "en";
  const dict = await getDictionary(locale);
  const basePath = `/${locale}`;

  return (
    <footer className="border-t border-stone-200 bg-stone-50">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-3">
          <div>
            <h3 className="text-xl font-semibold tracking-tight text-stone-900">
              {dict.footer.brand}
            </h3>
            <p className="mt-2 text-sm text-stone-600">
              {dict.footer.description}
            </p>
          </div>
          <div>
            <h4 className="font-semibold text-stone-900">
              {dict.footer.planStay}
            </h4>
            <ul className="mt-4 space-y-2 text-sm">
              <li>
                <Link
                  href={`${basePath}/#condo`}
                  className="text-stone-600 hover:text-stone-900 transition-colors"
                >
                  {dict.footer.links.condo}
                </Link>
              </li>
              {showRates && (
                <li>
                  <Link
                    href={`${basePath}/#pricing`}
                    className="text-stone-600 hover:text-stone-900 transition-colors"
                  >
                    {dict.footer.links.rates}
                  </Link>
                </li>
              )}
              <li>
                {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
                <a
                  href="/guidebook"
                  className="text-stone-600 hover:text-stone-900 transition-colors"
                >
                  {dict.footer.links.guidebook}
                </a>
              </li>
            </ul>
          </div>
          <div>
            <h4 className="font-semibold text-stone-900">{dict.footer.book}</h4>
            <ul className="mt-4 space-y-2 text-sm">
              <li>
                <Link
                  href={`${basePath}/#book`}
                  className="font-medium text-stone-900 hover:underline"
                >
                  {dict.footer.checkAvailability}
                </Link>
              </li>
              <li>
                <a
                  href={PRICING_CONFIG.airbnbUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-stone-600 hover:text-stone-900 transition-colors"
                >
                  {dict.footer.bookOnAirbnb}
                </a>
              </li>
            </ul>
          </div>
        </div>
        <div className="mt-12 border-t border-stone-200 pt-8 text-center text-xs text-stone-500">
          <p>
            &copy; {new Date().getFullYear()} {dict.footer.rights}
          </p>
        </div>
      </div>
    </footer>
  );
}
