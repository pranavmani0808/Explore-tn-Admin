import { supabase } from '@/lib/supabase/client';

// Calls the server-side staff API (api/staff.ts) with the signed-in staff session.
async function call<T>(init: RequestInit, query = ''): Promise<T> {
  const { data } = await supabase.auth.getSession();
  const res = await fetch(`/api/staff${query}`, {
    ...init,
    headers: { 'content-type': 'application/json', authorization: `Bearer ${data.session?.access_token ?? ''}` },
  });
  const body = await res.json().catch(() => ({ error: `Staff API returned ${res.status}` }));
  if (!res.ok) throw new Error(body.error || `Staff API returned ${res.status}`);
  return body as T;
}

export const staffList = <T = any>(resource: string) => call<T>({ method: 'GET' }, `?resource=${resource}`);
export const staffUpdate = <T = any>(resource: string, payload: Record<string, unknown>) =>
  call<T>({ method: 'POST', body: JSON.stringify({ resource, ...payload }) });
