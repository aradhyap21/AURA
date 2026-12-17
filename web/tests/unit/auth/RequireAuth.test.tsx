import { render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const replace = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace, push: vi.fn() }),
  usePathname: () => '/app/subjects/sub_os',
}));

import { AuthProvider, RequireAuth } from '@/lib/auth/auth';

const ui = () => (
  <AuthProvider><RequireAuth><p>secret</p></RequireAuth></AuthProvider>
);

describe('RequireAuth', () => {
  beforeEach(() => { window.history.replaceState(null, '', '/'); replace.mockClear(); window.localStorage.clear(); });
  it('redirects to login with next when signed out', async () => {
    render(ui());
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/login?next=%2Fapp%2Fsubjects%2Fsub_os'));
    expect(screen.queryByText('secret')).toBeNull();
  });
  it('keeps search and hash in next', async () => {
    window.history.replaceState(null, '', '/?tab=files#top');
    render(ui());
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/login?next=' + encodeURIComponent('/app/subjects/sub_os?tab=files#top')));
  });
  it('renders children for a demo user', async () => {
    window.localStorage.setItem('aura-demo-user', JSON.stringify({ id: 'demo-student', name: 'Demo Student', email: 'demo@aura.local' }));
    render(ui());
    expect(await screen.findByText('secret')).toBeInTheDocument();
    expect(replace).not.toHaveBeenCalled();
  });
});
