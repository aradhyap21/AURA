import { act, render, screen, waitFor } from '@testing-library/react';
import { useQuery } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const replace = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace, push: vi.fn() }),
  usePathname: () => '/app/subjects/x',
  useSearchParams: () => new URLSearchParams(),
}));

import { ApiError } from '@/lib/api/client';
import { createUnauthorizedHandler } from '@/lib/auth/unauthorized';
import { Providers } from '@/app/providers';

describe('createUnauthorizedHandler', () => {
  const make = () => {
    const signOut = vi.fn(async () => {});
    const redirect = vi.fn();
    const handler = createUnauthorizedHandler(() => ({ signOut, redirect, currentPath: () => '/app/subjects/s1?x=1', quietMs: 20 }));
    return { signOut, redirect, handler };
  };
  const flush = () => new Promise((r) => setTimeout(r, 0));

  it('signs out and redirects with next on a 401', async () => {
    const { signOut, redirect, handler } = make();
    handler(new ApiError(401, 'unauthorized', 'Please sign in to continue.'));
    await flush();
    expect(signOut).toHaveBeenCalledTimes(1);
    expect(redirect).toHaveBeenCalledWith('/login?next=' + encodeURIComponent('/app/subjects/s1?x=1'));
  });
  it('handles many simultaneous 401s once', async () => {
    const { signOut, redirect, handler } = make();
    for (let i = 0; i < 6; i++) handler(new ApiError(401, 'unauthorized', 'x'));
    await flush();
    expect(signOut).toHaveBeenCalledTimes(1);
    expect(redirect).toHaveBeenCalledTimes(1);
    await new Promise((r) => setTimeout(r, 40)); // after the quiet period a later 401 is handled again
    handler(new ApiError(401, 'unauthorized', 'x'));
    await flush();
    expect(redirect).toHaveBeenCalledTimes(2);
  });
  it('ignores other errors', async () => {
    const { signOut, handler } = make();
    handler(new ApiError(500, 'server', 'x'));
    handler(new ApiError(403, 'forbidden' as never, 'x'));
    handler(new Error('boom'));
    await flush();
    expect(signOut).not.toHaveBeenCalled();
  });
});

describe('QueryClient in Providers', () => {
  beforeEach(() => {
    replace.mockClear();
    window.localStorage.setItem('aura-demo-user', JSON.stringify({ id: 'demo-student', name: 'Demo Student', email: 'demo@aura.local' }));
    window.history.replaceState(null, '', '/app/subjects/s1');
  });
  afterEach(() => { window.localStorage.clear(); window.history.replaceState(null, '', '/'); });

  function Probe() {
    const a = useQuery({ queryKey: ['a'], queryFn: async () => { throw new ApiError(401, 'unauthorized', 'Please sign in to continue.'); } });
    const b = useQuery({ queryKey: ['b'], queryFn: async () => { throw new ApiError(401, 'unauthorized', 'Please sign in to continue.'); } });
    return <p>{a.isError && b.isError ? 'both failed' : 'loading'}</p>;
  }

  it('a 401 from a query signs out and goes to /login once', async () => {
    render(<Providers><Probe /></Providers>);
    await act(async () => {});
    await screen.findByText('both failed');
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/login?next=' + encodeURIComponent('/app/subjects/s1')));
    expect(replace).toHaveBeenCalledTimes(1);
    expect(window.localStorage.getItem('aura-demo-user')).toBeNull();
  });
});
