// Staff API: the only place that holds SUPABASE_SECRET_KEY. Every request must carry the
// signed-in staff member's Supabase access token; the role and permission are checked here,
// on the server, before the secret-key client touches the database.
import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';
import { hasPermission, mapDatabaseRoleToStaffRole } from '../src/lib/permissions/rbac.js';
import { EXPLORE_TN_EVENTS } from '../src/lib/events-data.js';
import type { StaffPermission, StaffRole } from '../src/types/staff';

type Staff = { id: string; email: string; role: StaffRole };
type Ctx = { db: SupabaseClient; staff: Staff; body: any };

const json = (status: number, data: unknown) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });

class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

// The Events app stores its event registry as one row of place_suggestions; it is not a traveler suggestion.
const EVENT_REGISTRY = 'GLOBAL_EVENT_REGISTRY';
const EVENT_HOST = 'event_host'; // must match the Events host portal and the place_suggestions update rule
const STAFF_ROLES = new Set(['super_admin', 'admin', 'content_manager', 'event_moderator', 'community_moderator', 'organizer_manager', 'ai_admin', 'analyst', 'support_agent', 'system_admin']);
const TRAVELER_ROLES = new Set(['explorer', 'scout', 'organizer']);
const ACCOUNT_STATUSES = new Set(['active', 'suspended', 'pending']);
const PLACE_DISTRICTS = new Set(['ariyalur', 'chengalpattu', 'chennai', 'coimbatore', 'cuddalore', 'dharmapuri', 'dindigul', 'erode', 'kallakurichi', 'kancheepuram', 'karur', 'krishnagiri', 'madurai', 'mayiladuthurai', 'nagapattinam', 'namakkal', 'nilgiris', 'perambalur', 'pudukkottai', 'ramanathapuram', 'ranipet', 'salem', 'sivaganga', 'tenkasi', 'thanjavur', 'theni', 'tiruchirappalli', 'tirunelveli', 'tirupattur', 'tiruppur', 'tiruvannamalai', 'tiruvarur', 'thoothukudi', 'vellore', 'viluppuram', 'virudhunagar', 'kanniyakumari', 'tiruvallur', 'around']);
const PLACE_CATEGORIES = new Set(['temple', 'fort', 'museum', 'park', 'lake', 'falls', 'beach', 'hill', 'cave', 'wildlife', 'heritage', 'market', 'viewpoint', 'adventure', 'other']);
const slugifyPlace = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
function normalizeDistrictKey(input: unknown): string {
  const s = String(input ?? '').toLowerCase().trim().replace(/\s+district$/, '').replace(/^the[- ]+/, '');
  const aliases: Record<string, string> = {
    kanchipuram: 'kancheepuram', kanyakumari: 'kanniyakumari', trichy: 'tiruchirappalli',
    tiruchirapalli: 'tiruchirappalli', tuticorin: 'thoothukudi', tirupur: 'tiruppur',
    tirupathur: 'tirupattur', villupuram: 'viluppuram', ooty: 'nilgiris',
  };
  return aliases[s] ?? s;
}
function normalizePlaceCategory(input: unknown): string {
  const c = String(input ?? '').toLowerCase().trim();
  const aliases: Record<string, string> = { temples: 'temple', waterfalls: 'falls', waterfall: 'falls', hills: 'hill', beaches: 'beach', viewpoints: 'viewpoint', forts: 'fort', museums: 'museum', parks: 'park', lakes: 'lake', caves: 'cave', markets: 'market' };
  const resolved = aliases[c] ?? c;
  return PLACE_CATEGORIES.has(resolved) ? resolved : 'other';
}

const need = (cond: unknown, message: string) => {
  if (!cond) throw new HttpError(400, message);
};
const pick = (body: any, keys: string[]) => Object.fromEntries(keys.filter((k) => body?.[k] !== undefined).map((k) => [k, body[k]]));
const rows = async (q: PromiseLike<{ data: any; error: any }>) => {
  const { data, error } = await q;
  if (error) throw new HttpError(500, error.message);
  return data;
};
const count = async (db: SupabaseClient, table: string, filter?: [string, string]) => {
  let q = db.from(table).select('*', { count: 'exact', head: true });
  if (filter) q = q.eq(filter[0], filter[1]);
  const { count: n } = await q;
  return n ?? 0;
};

// Main-site travelers sign in with Clerk, so many never get a public.users row.
// shortcut: reads up to 2,000 Clerk users; page further when the site grows past that.
type ClerkUser = { id: string; email: string; name: string; created_at: string; last_sign_in_at: string | null };
async function clerkUsers(): Promise<ClerkUser[] | null> {
  const key = process.env.CLERK_SECRET_KEY;
  if (!key) return null;
  const out: ClerkUser[] = [];
  for (let offset = 0; offset < 2000; offset += 500) {
    const res = await fetch(`https://api.clerk.com/v1/users?limit=500&offset=${offset}&order_by=-created_at`, { headers: { authorization: `Bearer ${key}` } });
    if (!res.ok) throw new HttpError(502, `Clerk returned ${res.status} when listing main-site accounts`);
    const page: any[] = await res.json();
    for (const u of page) {
      const primary = u.email_addresses?.find((e: any) => e.id === u.primary_email_address_id) ?? u.email_addresses?.[0];
      out.push({
        id: u.id,
        email: (primary?.email_address ?? '').toLowerCase(),
        name: [u.first_name, u.last_name].filter(Boolean).join(' ') || u.username || '',
        created_at: new Date(u.created_at).toISOString(),
        last_sign_in_at: u.last_sign_in_at ? new Date(u.last_sign_in_at).toISOString() : null,
      });
    }
    if (page.length < 500) break;
  }
  return out;
}

async function clerkUser(id: string): Promise<ClerkUser | null> {
  return (await clerkUsers())?.find((u) => u.id === id) ?? null;
}

// Permanently removes an account everywhere the Users page reads it from: the public.users row (its profile,
// stats, visits, trips and reviews go with it), the Supabase login, and the main-site (Clerk) account.
async function deleteAccount(ctx: Ctx) {
  const { db, staff, body } = ctx;
  const id = String(body.id);
  const row = await rows(db.from('users').select('email, role').eq('id', id).maybeSingle());
  const email: string | undefined = row?.email ?? (id.startsWith('user_') ? (await clerkUser(id))?.email : undefined);
  if (!email) throw new HttpError(404, 'User not found');
  if (row && STAFF_ROLES.has(row.role) && !hasPermission(staff.role, 'manage_rbac')) throw new HttpError(403, 'Only a Super Admin can delete staff accounts');

  const clerk = (await clerkUsers())?.find((c) => c.id === id || c.email === email.toLowerCase());
  if (clerk) {
    const res = await fetch(`https://api.clerk.com/v1/users/${clerk.id}`, { method: 'DELETE', headers: { authorization: `Bearer ${process.env.CLERK_SECRET_KEY}` } });
    if (!res.ok && res.status !== 404) throw new HttpError(502, `Clerk returned ${res.status} when deleting the main-site account`);
  }
  if (!id.startsWith('user_')) {
    const { error } = await db.auth.admin.deleteUser(id);
    if (error && error.status !== 404) throw new HttpError(400, error.message);
  }
  if (row) await rows(db.from('users').delete().eq('id', id).select('id'));
  await audit(ctx, 'USER_DELETED', 'user', id, email, { role: row?.role ?? 'explorer' });
  return { id, deleted: true };
}

async function audit(ctx: Ctx, action: string, entityType: string, entityId: string, entityName: string, details: unknown) {
  await ctx.db.from('audit_logs').insert({
    actor_id: ctx.staff.id,
    performed_by: ctx.staff.email,
    role: ctx.staff.role,
    action,
    entity_type: entityType,
    entity_id: entityId,
    entity_name: entityName,
    details: JSON.stringify(details),
  });
}

// resource -> permission and handlers. GET lists, POST changes one record.
async function eventRegistry(db: SupabaseClient) {
  const row = await rows(db.from('place_suggestions').select('id, description').eq('category', EVENT_REGISTRY).maybeSingle());
  need(row, 'The event registry row is missing');
  let data: any = {};
  try {
    data = JSON.parse(row.description || '{}');
  } catch {
    throw new HttpError(500, 'The event registry is not valid JSON; refusing to overwrite it');
  }
  return { id: row.id as string, data };
}

const ALERT_TYPES = ['weather', 'flood', 'landslide', 'road', 'fire', 'other'];
const ALERT_SEVERITIES = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];

const COMMUNITY_COLUMNS = 'id, kind, author_name, contact, subject, subject_slug, rating, body, has_photo, photo_url, status, created_at, reviewed_at, reviewed_by';

const resources: Record<string, { permission: StaffPermission; list?: (c: Ctx) => Promise<unknown>; update?: (c: Ctx) => Promise<unknown> }> = {
  stats: {
    permission: 'view_dashboard',
    list: async ({ db }) => {
      const [userRows, clerk, registry, suggestions, queries, reviews, trips, places] = await Promise.all([
        rows(db.from('users').select('email, role')),
        clerkUsers(),
        eventRegistry(db),
        db.from('place_suggestions').select('*', { count: 'exact', head: true }).eq('status', 'pending').neq('category', EVENT_REGISTRY).then(({ count: n, error }) => {
          if (error) throw new HttpError(500, error.message);
          return n ?? 0;
        }),
        count(db, 'user_queries', ['status', 'open']),
        count(db, 'user_reviews', ['status', 'flagged']),
        count(db, 'saved_trips'),
        count(db, 'places'),
      ]);
      // Same totals the Users and Events pages show: database rows plus main-site (Clerk) accounts, matched by
      // email; registry events plus built-in events, minus the ones staff hid.
      const users = new Set([...userRows.map((u: any) => String(u.email).toLowerCase()), ...(clerk ?? []).map((c) => c.email)]).size;
      const staff = userRows.filter((u: any) => STAFF_ROLES.has((u.role || '').toLowerCase())).length;
      const hidden = new Set<string>(registry.data.deletedIds ?? []);
      const events = [...(registry.data.events ?? []), ...EXPLORE_TN_EVENTS].filter((e: any) => !hidden.has(e.id)).length;
      return { users, staff, events, pendingSuggestions: suggestions, openQueries: queries, flaggedReviews: reviews, savedTrips: trips, places };
    },
  },

  users: {
    permission: 'manage_users',
    // Every database row plus every main-site (Clerk) account, matched by email.
    list: async ({ db }) => {
      const [dbRows, clerk] = await Promise.all([rows(db.from('users').select('id, name, email, role, status, suspended_until, created_at')), clerkUsers()]);
      const byEmail = new Map<string, any>(dbRows.map((r: any) => [r.email.toLowerCase(), { ...r, source: 'database', last_sign_in_at: null }]));
      for (const c of clerk ?? []) {
        const row = byEmail.get(c.email);
        byEmail.set(c.email, row
          ? { ...row, name: row.name || c.name, source: 'main site', clerk_id: c.id, last_sign_in_at: c.last_sign_in_at }
          : { id: c.id, email: c.email, name: c.name || c.email.split('@')[0], role: 'explorer', status: 'active', created_at: c.created_at, source: 'main site', clerk_id: c.id, last_sign_in_at: c.last_sign_in_at });
      }
      const users = [...byEmail.values()].sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
      return { users, mainSiteConnected: clerk !== null };
    },
    update: async (ctx) => {
      const { db, staff, body } = ctx;
      need(body.id, 'id is required');
      need(body.id !== staff.id, 'You cannot change your own account here');
      if (body.action === 'delete') return deleteAccount(ctx);
      const patch: Record<string, any> = pick(body, ['name', 'role', 'status']);
      // One-week suspension; a database job (pg_cron 'lift-ended-suspensions') sets the account active again.
      if (body.action === 'suspend') Object.assign(patch, { status: 'suspended', suspended_until: new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString() });
      if (patch.role) patch.role = String(patch.role).toLowerCase();
      if (patch.status) patch.status = String(patch.status).toLowerCase();
      need(!patch.role || STAFF_ROLES.has(patch.role) || TRAVELER_ROLES.has(patch.role), 'Unknown role');
      need(!patch.status || ACCOUNT_STATUSES.has(patch.status), 'Unknown status');

      let current = await rows(db.from('users').select('email, role, status').eq('id', body.id).maybeSingle());
      if (!current) {
        // A main-site account with no row yet: create it under the Clerk id, as the main site would.
        const c = String(body.id).startsWith('user_') ? await clerkUser(body.id) : null;
        if (!c) throw new HttpError(404, 'User not found');
        await rows(db.from('users').insert({ id: c.id, email: c.email, name: c.name || c.email.split('@')[0], role: 'explorer', status: 'active' }));
        current = { email: c.email, role: 'explorer', status: 'active' };
      }
      const touchesStaff = STAFF_ROLES.has(current.role) || (patch.role && STAFF_ROLES.has(patch.role));
      if (touchesStaff && !hasPermission(staff.role, 'manage_rbac')) throw new HttpError(403, 'Only a Super Admin can change staff accounts');
      if (body.password !== undefined) {
        need(STAFF_ROLES.has(current.role), 'Passwords can only be set here for staff accounts');
        need(String(body.password).length >= 8, 'The new password must be at least 8 characters');
        const { error } = await db.auth.admin.updateUserById(body.id, { password: String(body.password) });
        if (error) throw new HttpError(400, error.message);
        await audit(ctx, 'STAFF_PASSWORD_CHANGED', 'user', body.id, current.email, {}); // never log the password
      }

      // A status set by hand (active, or suspended with no end date) replaces any timed suspension.
      if (body.action !== 'suspend' && patch.status && patch.status !== current.status) patch.suspended_until = null;
      const updated = await rows(db.from('users').update({ ...patch, updated_at: new Date().toISOString() }).eq('id', body.id).select('id, name, email, role, status, suspended_until, created_at').single());
      await audit(ctx, 'USER_UPDATED', 'user', body.id, current.email, patch);
      return updated;
    },
  },

  // Creates a Supabase Auth login plus its public.users row, so the new staff member can sign in.
  'staff-create': {
    permission: 'manage_rbac',
    update: async (ctx) => {
      const { db, body } = ctx;
      const email = String(body.email || '').trim().toLowerCase();
      const role = String(body.role || '').toLowerCase();
      need(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email), 'A valid email is required');
      need(String(body.password || '').length >= 8, 'The temporary password must be at least 8 characters');
      need(STAFF_ROLES.has(role), 'Pick a staff role');
      need(String(body.name || '').trim(), 'Name is required');

      const { data, error } = await db.auth.admin.createUser({ email, password: body.password, email_confirm: true, user_metadata: { full_name: body.name } });
      if (error) throw new HttpError(400, error.message);
      const { error: rowError } = await db.from('users').insert({ id: data.user.id, email, name: String(body.name).trim(), role, status: 'active' });
      if (rowError) {
        await db.auth.admin.deleteUser(data.user.id); // don't leave a login with no staff row
        throw new HttpError(400, rowError.message);
      }
      await audit(ctx, 'STAFF_CREATED', 'user', data.user.id, email, { role });
      return { id: data.user.id, email, name: body.name, role, status: 'active', created_at: new Date().toISOString() };
    },
  },

  // Event host logins for the separate Events host portal. Hosts are not staff: they get no
  // public.users staff row, only app_metadata.role = 'event_host', which the database rules check.
  // shortcut: lists up to 1,000 auth users; page further when accounts grow past that.
  'event-hosts': {
    permission: 'manage_users',
    list: async ({ db }) => {
      const { data, error } = await db.auth.admin.listUsers({ perPage: 1000 });
      if (error) throw new HttpError(500, error.message);
      return (data.users as User[])
        .filter((u) => u.app_metadata?.role === EVENT_HOST)
        .map((u) => ({ id: u.id, email: u.email, name: u.user_metadata?.full_name ?? '', created_at: u.created_at, last_sign_in_at: u.last_sign_in_at ?? null }));
    },
    update: async (ctx) => {
      const { db, body } = ctx;
      if (body.action === 'revoke') {
        need(body.id, 'id is required');
        const { data: found, error: findError } = await db.auth.admin.getUserById(body.id);
        if (findError || !found.user) throw new HttpError(404, 'Host not found');
        need(found.user.app_metadata?.role === EVENT_HOST, 'That account is not an event host');
        // Clears the role and blocks sign-in. Takes effect at once: the database rule and the host portal
        // check the live account through public.is_event_host(), not the role in the login token.
        const { error } = await db.auth.admin.updateUserById(body.id, { app_metadata: { role: null }, ban_duration: '876000h' });
        if (error) throw new HttpError(400, error.message);
        await audit(ctx, 'EVENT_HOST_REVOKED', 'user', body.id, found.user.email ?? body.id, {});
        return { id: body.id };
      }
      const email = String(body.email || '').trim().toLowerCase();
      const name = String(body.name || '').trim();
      need(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email), 'A valid email is required');
      need(String(body.password || '').length >= 8, 'The temporary password must be at least 8 characters');
      need(name, 'Name is required');
      const { data, error } = await db.auth.admin.createUser({ email, password: body.password, email_confirm: true, user_metadata: { full_name: name }, app_metadata: { role: EVENT_HOST } });
      if (error) throw new HttpError(400, error.message);
      await audit(ctx, 'EVENT_HOST_CREATED', 'user', data.user.id, email, {});
      return { id: data.user.id, email, name, created_at: data.user.created_at, last_sign_in_at: null };
    },
  },

  suggestions: {
    permission: 'manage_suggestions',
    list: ({ db }) => rows(db.from('place_suggestions').select('*').neq('category', EVENT_REGISTRY).order('created_at', { ascending: false }).limit(500)),
    update: async (ctx) => {
      const { db, staff, body } = ctx;
      need(body.id, 'id is required');
      need(['pending', 'approved', 'rejected'].includes(body.status), 'Unknown status');
      const updated = await rows(
        db.from('place_suggestions')
          .update({ status: body.status, review_notes: body.review_notes ?? null, reviewed_by: staff.email, updated_at: new Date().toISOString() })
          .eq('id', body.id).neq('category', EVENT_REGISTRY).select('*').single(),
      );
      if (body.status === 'approved') {
        const distKey = normalizeDistrictKey(updated.district);
        const dbDistrict = PLACE_DISTRICTS.has(distKey) && distKey !== 'around' ? distKey : null;
        const baseSlug = slugifyPlace(String(updated.name ?? '')) || `place-${updated.id.slice(0, 8)}`;
        const existing = await rows(db.from('places').select('id').eq('slug', baseSlug).maybeSingle());
        if (!existing) {
          await rows(db.from('places').insert({
            name: updated.name,
            slug: baseSlug,
            district: dbDistrict,
            source_table: 'places',
            category: normalizePlaceCategory(updated.category),
            description: updated.description ?? null,
            address: updated.address ?? null,
            latitude: updated.latitude ?? null,
            longitude: updated.longitude ?? null,
            image_url: /^https:\/\/\S+$/.test(updated.image_url ?? '') ? updated.image_url : null,
            is_verified: true,
            updated_at: new Date().toISOString(),
          }).select('id').single());
        }
      }
      await audit(ctx, `SUGGESTION_${body.status.toUpperCase()}`, 'place_suggestion', body.id, updated.name, { review_notes: body.review_notes });
      return updated;
    },
  },

  queries: {
    permission: 'manage_helpdesk',
    list: ({ db }) => rows(db.from('user_queries').select('*').order('created_at', { ascending: false }).limit(500)),
    update: async (ctx) => {
      const { db, staff, body } = ctx;
      need(body.id, 'id is required');
      need(['open', 'in_progress', 'resolved'].includes(body.status), 'Unknown status');
      const resolved = body.status === 'resolved';
      const updated = await rows(
        db.from('user_queries')
          .update({ status: body.status, reply: body.reply ?? null, resolved_by: resolved ? staff.email : null, resolved_at: resolved ? new Date().toISOString() : null })
          .eq('id', body.id).select('*').single(),
      );
      await audit(ctx, `QUERY_${body.status.toUpperCase()}`, 'user_query', body.id, updated.subject, { reply: body.reply });
      return updated;
    },
  },

  reviews: {
    permission: 'manage_reviews',
    list: ({ db }) => rows(db.from('user_reviews').select('*').order('created_at', { ascending: false }).limit(500)),
    update: async (ctx) => {
      const { db, body } = ctx;
      need(body.id, 'id is required');
      need(['published', 'flagged', 'hidden'].includes(body.status), 'Unknown status');
      const updated = await rows(db.from('user_reviews').update({ status: body.status, updated_at: new Date().toISOString() }).eq('id', body.id).select('*').single());
      await audit(ctx, `REVIEW_${body.status.toUpperCase()}`, 'user_review', body.id, updated.place_name, {});
      return updated;
    },
  },

  // What travellers send from the main site: stories, place reviews, festival suggestions and event interest
  // (community_posts). Approved stories and reviews show on the site; the other two are for staff only.
  community: {
    permission: 'manage_reviews',
    list: ({ db }) => rows(db.from('community_posts').select(COMMUNITY_COLUMNS).order('created_at', { ascending: false }).limit(200)),
    update: async (ctx) => {
      const { db, staff, body } = ctx;
      need(body.id, 'id is required');
      if (body.action === 'photo') return rows(db.from('community_posts').select('id, photo_data, photo_url').eq('id', body.id).single());
      need(['approved', 'rejected'].includes(body.status), 'Unknown status');
      const post = await rows(db.from('community_posts').select('id, photo_data, photo_url').eq('id', body.id).single());
      const file = `${post.id}.jpg`;
      const photos = db.storage.from('community-photos');
      let photo_url: string | null = post.photo_url;
      // The picture sits in the row until a person has seen it. Approving moves it to public storage,
      // rejecting deletes it.
      if (body.status === 'approved' && post.photo_data) {
        const bytes = Buffer.from(String(post.photo_data).split(',')[1] ?? '', 'base64');
        const { error } = await photos.upload(file, bytes, { contentType: 'image/jpeg', upsert: true });
        if (error) throw new HttpError(500, `The photo could not be saved: ${error.message}`);
        photo_url = photos.getPublicUrl(file).data.publicUrl;
      }
      if (body.status === 'rejected' && post.photo_url) {
        const { error } = await photos.remove([file]);
        if (error) throw new HttpError(500, `The photo could not be removed: ${error.message}`);
        photo_url = null;
      }
      const updated = await rows(
        db.from('community_posts')
          .update({ status: body.status, photo_data: null, photo_url, reviewed_at: new Date().toISOString(), reviewed_by: staff.email })
          .eq('id', body.id)
          .select(COMMUNITY_COLUMNS)
          .single(),
      );
      await audit(ctx, `COMMUNITY_POST_${body.status.toUpperCase()}`, 'community_post', updated.id, updated.subject, { kind: updated.kind });
      return updated;
    },
  },

  // Places stored in unified public.places. Staff create, edit, delete, or set/clear each photo.
  places: {
    permission: 'manage_places',
    list: async ({ db }) => {
      const cols = 'id, name, slug, category, sub_category, description, address, latitude, longitude, rating, entry_fee, timings, best_season, tags, image_url, is_verified, district';
      const all: any[] = [];
      for (let from = 0; ; from += 1000) {
        const batch = await rows(db.from('places').select(cols).order('id').range(from, from + 999));
        all.push(...batch.map((r: any) => ({ ...r, district: r.district || 'around' })));
        if (batch.length < 1000) break;
      }
      return all.sort((a, b) => String(a.name ?? '').localeCompare(String(b.name ?? '')));
    },
    update: async (ctx) => {
      const { db, body } = ctx;
      const cols = 'id, name, slug, category, sub_category, description, address, latitude, longitude, rating, entry_fee, timings, best_season, image_url, is_verified, district';

      if (body.action === 'delete') {
        need(body.id, 'id is required');
        const gone = await rows(db.from('places').delete().eq('id', body.id).select('id, name, district').single());
        const dist = gone.district || body.district || 'around';
        await audit(ctx, 'PLACE_DELETED', 'place', gone.id, gone.name, { district: dist });
        return { ...gone, district: dist };
      }

      if (body.action === 'save') {
        const district = normalizeDistrictKey(body.district);
        need(PLACE_DISTRICTS.has(district), 'Unknown district');
        const dbDistrict = district === 'around' ? null : district;
        const text = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null);
        const num = (v: unknown) => (v === '' || v == null ? null : Number(v));
        const place = {
          name: text(body.name),
          slug: text(body.slug) ?? slugifyPlace(String(body.name ?? '')),
          district: dbDistrict,
          category: text(body.category) ?? 'other',
          sub_category: text(body.sub_category),
          description: text(body.description),
          address: text(body.address),
          latitude: num(body.latitude),
          longitude: num(body.longitude),
          rating: num(body.rating) ?? 0,
          entry_fee: text(body.entry_fee) ?? 'Free',
          timings: text(body.timings),
          best_season: text(body.best_season),
          image_url: text(body.image_url),
          is_verified: Boolean(body.is_verified),
          updated_at: new Date().toISOString(),
        };
        need(place.name, 'Name is required');
        need(place.rating >= 0 && place.rating <= 5, 'Rating must be between 0 and 5');
        need(!place.image_url || /^https:\/\/\S+$/.test(place.image_url), 'The image must be an https:// link');
        need([place.latitude, place.longitude].every((n) => n === null || Number.isFinite(n)), 'Latitude and longitude must be numbers');
        const saved = body.id
          ? await rows(db.from('places').update(place).eq('id', body.id).select(cols).single())
          : await rows(db.from('places').insert({ ...place, source_table: 'places' }).select(cols).single());
        const outDistrict = saved.district || 'around';
        await audit(ctx, body.id ? 'PLACE_UPDATED' : 'PLACE_CREATED', 'place', saved.id, saved.name, { district: outDistrict });
        return { ...saved, district: outDistrict };
      }

      // Default: set or clear just the photo (Media > Place photos).
      need(body.id, 'id is required');
      const image = body.image_url ? String(body.image_url).trim() : null;
      need(!image || /^https:\/\/[^\s]+$/.test(image), 'The image must be an https:// link');
      const updated = await rows(db.from('places').update({ image_url: image, updated_at: new Date().toISOString() }).eq('id', body.id).select(cols).single());
      const outDistrict = updated.district || 'around';
      await audit(ctx, image ? 'PLACE_IMAGE_SET' : 'PLACE_IMAGE_REMOVED', 'place', body.id, updated.name, { district: outDistrict, image_url: image });
      return { ...updated, district: outDistrict };
    },
  },

  // Trip plans built for a client. The public site shows one at /trip/<id> to anyone who has the link.
  trips: {
    permission: 'manage_places',
    list: ({ db }) => rows(db.from('client_trips').select('*').order('updated_at', { ascending: false })),
    update: async (ctx) => {
      const { db, body, staff } = ctx;
      if (body.action === 'delete') {
        need(body.id, 'id is required');
        const gone = await rows(db.from('client_trips').delete().eq('id', body.id).select('id, title').single());
        await audit(ctx, 'CLIENT_TRIP_DELETED', 'client_trip', gone.id, gone.title, {});
        return gone;
      }
      const text = (v: unknown, max: number) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);
      need(Array.isArray(body.days) && body.days.length <= 30, 'A plan can have up to 30 days');
      const days = body.days.map((d: any) => ({
        places: (Array.isArray(d?.places) ? d.places : []).slice(0, 30).map((p: any) => ({
          name: text(p?.name, 200),
          category: text(p?.category, 40),
          description: text(p?.description, 1000),
          time: text(p?.time, 60),
          fare: text(p?.fare, 60),
          hours: text(p?.hours, 80),
          address: text(p?.address, 300),
          highlights: (Array.isArray(p?.highlights) ? p.highlights : []).map((h: unknown) => text(h, 80)).filter(Boolean).slice(0, 6),
          latitude: Number(p?.latitude),
          longitude: Number(p?.longitude),
          image_url: /^https:\/\/\S+$/.test(p?.image_url ?? '') ? p.image_url : null,
        })),
      }));
      const places = days.flatMap((d: any) => d.places);
      need(places.length, 'Add at least one place');
      need(places.every((p: any) => p.name && Number.isFinite(p.latitude) && Number.isFinite(p.longitude)), 'Every place needs a name and a location');
      const trip = {
        title: text(body.title, 120),
        client_name: text(body.client_name, 120),
        note: text(body.note, 2000),
        interests: Array.isArray(body.interests) ? body.interests.map(String).slice(0, 20) : [],
        days,
        updated_at: new Date().toISOString(),
      };
      need(trip.title, 'Title is required');
      const saved = body.id
        ? await rows(db.from('client_trips').update(trip).eq('id', body.id).select('*').single())
        : await rows(db.from('client_trips').insert({ ...trip, created_by: staff.email }).select('*').single());
      await audit(ctx, body.id ? 'CLIENT_TRIP_UPDATED' : 'CLIENT_TRIP_CREATED', 'client_trip', saved.id, saved.title, {});
      return saved;
    },
  },

  // Curated road trips (road_routes). One POST does create, edit or delete.
  routes: {
    permission: 'manage_routes',
    list: ({ db }) => rows(db.from('road_routes').select('*').order('created_at')),
    update: async (ctx) => {
      const { db, body } = ctx;
      if (body.action === 'delete') {
        need(body.id, 'id is required');
        const gone = await rows(db.from('road_routes').delete().eq('id', body.id).select('id, title').single());
        await audit(ctx, 'ROUTE_DELETED', 'road_route', gone.id, gone.title, {});
        return gone;
      }
      const clean = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null);
      const route = {
        title: clean(body.title),
        origin: clean(body.origin),
        destination: clean(body.destination),
        distance_km: body.distance_km === '' || body.distance_km == null ? null : Number(body.distance_km),
        duration: clean(body.duration),
        description: clean(body.description),
        stops: Array.isArray(body.stops) ? body.stops.map(clean).filter(Boolean) : [],
        status: body.status === 'published' ? 'published' : 'draft',
        updated_at: new Date().toISOString(),
      };
      need(route.title && route.origin && route.destination, 'Title, start and end are required');
      need(route.distance_km === null || route.distance_km > 0, 'Distance must be a positive number');
      const saved = body.id
        ? await rows(db.from('road_routes').update(route).eq('id', body.id).select('*').single())
        : await rows(db.from('road_routes').insert(route).select('*').single());
      await audit(ctx, body.id ? 'ROUTE_UPDATED' : 'ROUTE_CREATED', 'road_route', saved.id, saved.title, { status: saved.status });
      return saved;
    },
  },

  // Events: the public site merges its built-in events with the registry row in place_suggestions
  // ({ events: added or edited events, deletedIds: hidden ones }). Staff edit that row.
  events: {
    permission: 'manage_events',
    list: async ({ db }) => (await eventRegistry(db)).data,
    update: async (ctx) => {
      const { db, body } = ctx;
      const { id, data } = await eventRegistry(db);
      const events: any[] = Array.isArray(data.events) ? data.events : [];
      const deletedIds: string[] = Array.isArray(data.deletedIds) ? data.deletedIds : [];
      let action: string;
      let target: any;
      if (body.action === 'delete') {
        need(body.id, 'id is required');
        target = events.find((e) => e.id === body.id) ?? { id: body.id, title: body.title };
        data.events = events.filter((e) => e.id !== body.id);
        data.deletedIds = [...new Set([...deletedIds, body.id])];
        action = 'EVENT_DELETED';
      } else {
        const ev = body.event;
        need(ev && typeof ev === 'object' && ev.id && ev.slug, 'event with id and slug is required');
        need(String(ev.title ?? '').trim() && ev.startDate && ev.district, 'Title, start date and district are required');
        target = ev;
        data.events = [ev, ...events.filter((e) => e.id !== ev.id)];
        // Editing a built-in event saves a copy under a new id and hides the original.
        data.deletedIds = body.replacesId ? [...new Set([...deletedIds, body.replacesId])] : deletedIds;
        action = events.some((e) => e.id === ev.id) || body.replacesId ? 'EVENT_UPDATED' : 'EVENT_CREATED';
      }
      data.lastSyncedAt = new Date().toISOString();
      await rows(db.from('place_suggestions').update({ description: JSON.stringify(data) }).eq('id', id).select('id'));
      await audit(ctx, action, 'event', target.id, target.title ?? target.id, {});
      return data;
    },
  },

  // Road and safety alerts (safety_alerts). The public site shows the active ones.
  alerts: {
    permission: 'manage_places',
    list: ({ db }) => rows(db.from('safety_alerts').select('*').order('created_at', { ascending: false })),
    update: async (ctx) => {
      const { db, body } = ctx;
      if (body.action === 'delete') {
        need(body.id, 'id is required');
        const gone = await rows(db.from('safety_alerts').delete().eq('id', body.id).select('id, title').single());
        await audit(ctx, 'ALERT_DELETED', 'safety_alert', gone.id, gone.title, {});
        return gone;
      }
      const text = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null);
      const num = (v: unknown) => (v === '' || v == null ? null : Number(v));
      const alert = {
        title: text(body.title),
        district: text(body.district),
        description: text(body.description),
        alert_type: ALERT_TYPES.includes(body.alert_type) ? body.alert_type : 'road',
        severity: ALERT_SEVERITIES.includes(body.severity) ? body.severity : 'LOW',
        latitude: num(body.latitude),
        longitude: num(body.longitude),
        active: body.active !== false,
        expires_at: text(body.expires_at),
      };
      need(alert.title && alert.district, 'Title and district are required');
      const saved = body.id
        ? await rows(db.from('safety_alerts').update(alert).eq('id', body.id).select('*').single())
        : await rows(db.from('safety_alerts').insert(alert).select('*').single());
      await audit(ctx, body.id ? 'ALERT_UPDATED' : 'ALERT_CREATED', 'safety_alert', saved.id, saved.title, { active: saved.active, severity: saved.severity });
      return saved;
    },
  },

  audit: {
    permission: 'view_audit_logs',
    list: ({ db }) => rows(db.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(500)),
  },
};

async function authenticate(req: Request, db: SupabaseClient): Promise<Staff> {
  const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
  if (!token) throw new HttpError(401, 'Sign in again');
  const { data, error } = await db.auth.getUser(token);
  if (error || !data.user) throw new HttpError(401, 'Sign in again');
  const row = await rows(db.from('users').select('role, status').eq('id', data.user.id).maybeSingle());
  const role = row && (row.status || 'active') === 'active' ? mapDatabaseRoleToStaffRole(row.role) : null;
  if (!role) throw new HttpError(403, 'Not an active staff account');
  return { id: data.user.id, email: data.user.email ?? '', role };
}

export async function handle(req: Request): Promise<Response> {
  try {
    const url = process.env.SUPABASE_URL;
    const key = process.env.SUPABASE_SECRET_KEY;
    if (!url || !key) throw new HttpError(503, 'The staff API is not configured (SUPABASE_URL / SUPABASE_SECRET_KEY)');
    const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

    const staff = await authenticate(req, db);
    const isPost = req.method === 'POST';
    const body = isPost ? await req.json().catch(() => ({})) : {};
    const name = isPost ? body.resource : new URL(req.url).searchParams.get('resource');
    const resource = resources[name ?? ''];
    const run = isPost ? resource?.update : resource?.list;
    if (!resource || !run) throw new HttpError(404, 'Unknown resource');
    if (!hasPermission(staff.role, resource.permission)) throw new HttpError(403, `Your role does not have ${resource.permission}`);

    return json(200, await run({ db, staff, body }));
  } catch (e) {
    const status = e instanceof HttpError ? e.status : 500;
    if (status === 500) console.error('[staff api]', e);
    return json(status, { error: e instanceof Error ? e.message : 'Unexpected error' });
  }
}

export const GET = handle;
export const POST = handle;
