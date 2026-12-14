// Links to the public ExploreTN site, so staff can check a page before or after changing it.
export const SITE = (import.meta.env.VITE_PUBLIC_WEBSITE_URL || 'https://explore-tn-ochre.vercel.app').replace(/\/$/, '');
const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export const siteDistrictUrl = (slug: string) => `${SITE}/districts/${slug}`;
export const sitePlaceUrl = (slugOrName: string) => `${SITE}/place/${slugify(slugOrName)}`;
export const siteTripUrl = (id: string) => `${SITE}/trip/${id}`;
