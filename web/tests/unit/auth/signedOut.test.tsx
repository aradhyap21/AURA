import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const cb = vi.hoisted(() => ({ fn: null as null | ((e: string, s: unknown) => void) }));
vi.mock('@/lib/auth/supabase', () => ({
  supabaseEnabled: () => true,
  getSupabase: async () => ({
    auth: {
      getSession: async () => ({ data: { session: null } }),
      onAuthStateChange: (f: (e: string, s: unknown) => void) => { cb.fn = f; return { data: { subscription: { unsubscribe() {} } } }; },
      signOut: async () => ({}),
    },
  }),
}));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }), usePathname: () => '/', useSearchParams: () => new URLSearchParams(),
}));

import { AuthProvider, useAuth } from '@/lib/auth/auth';

function Probe() {
  const a = useAuth();
  return (<><p>signedOut:{String(a.signedOut)}</p><p>user:{a.user?.email ?? 'none'}</p><button onClick={() => void a.signOut()}>out</button></>);
}

describe('signedOut flag', () => {
  beforeEach(() => window.localStorage.clear());
  it('clears when a session is applied from an OAuth callback', async () => {
    render(<AuthProvider><Probe /></AuthProvider>);
    await waitFor(() => expect(cb.fn).not.toBeNull());
    await userEvent.click(screen.getByText('out'));
    expect(await screen.findByText('signedOut:true')).toBeInTheDocument();
    await act(async () => { cb.fn!('SIGNED_IN', { access_token: 't', user: { id: 'g1', email: 'g@x.com' } }); });
    expect(await screen.findByText('signedOut:false')).toBeInTheDocument();
    expect(screen.getByText('user:g@x.com')).toBeInTheDocument();
  });
});
