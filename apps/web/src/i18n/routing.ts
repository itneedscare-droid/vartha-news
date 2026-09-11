import { defineRouting } from 'next-intl/routing';
import { createNavigation } from 'next-intl/navigation';

export const routing = defineRouting({
  locales: ['kn', 'en'],
  defaultLocale: 'kn',
  localePrefix: 'as-needed', // No prefix for default locale (kn)
});

export const { Link, redirect, usePathname, useRouter, getPathname } =
  createNavigation(routing);
