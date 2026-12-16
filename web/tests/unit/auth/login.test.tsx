import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const replace = vi.fn();
let search = '';
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace, push: vi.fn() }),
  usePathname: () => '/login',
  useSearchParams: () => new URLSearchParams(search),
}));

import { AuthProvider } from '@/lib/auth/auth';
import LoginPage from '@/app/login/page';

const ui = () => <AuthProvider><LoginPage /></AuthProvider>;

describe('login page', () => {
  beforeEach(() => { replace.mockClear(); window.localStorage.clear(); search = ''; });
  it('disables Google without Supabase env', async () => {
    render(ui());
    expect(await screen.findByRole('button', { name: 'Continue with Google' })).toBeDisabled();
    expect(screen.queryByLabelText('Email')).toBeNull();
  });
  it('demo sign-in returns to next', async () => {
    search = 'next=/app/settings';
    render(ui());
    await userEvent.click(await screen.findByRole('button', { name: 'Try the demo' }));
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/app/settings'));
    expect(JSON.parse(window.localStorage.getItem('aura-demo-user')!).id).toBe('demo-student');
  });
  it('demo sign-in defaults to /app', async () => {
    render(ui());
    await userEvent.click(await screen.findByRole('button', { name: 'Try the demo' }));
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/app'));
  });
});
