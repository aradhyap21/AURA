import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  usePathname: () => '/app',
  useSearchParams: () => new URLSearchParams(),
}));

import { setupMockApi } from '../helpers/mockServer';
import { AuthProvider } from '@/lib/auth/auth';
import SubjectsPage from '@/app/app/page';
import { api } from '@/lib/api/client';

setupMockApi('demo-student');

const renderPage = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}><AuthProvider><SubjectsPage /></AuthProvider></QueryClientProvider>,
  );
};

describe('My subjects page', () => {
  beforeEach(() => {
    window.localStorage.setItem('aura-demo-user', JSON.stringify({ id: 'demo-student', name: 'Demo Student', email: 'demo@aura.local' }));
  });
  it('shows the seeded subject card', async () => {
    renderPage();
    expect(await screen.findByRole('link', { name: 'Operating Systems' })).toBeInTheDocument();
    expect(screen.getByText('Exam in 2 days')).toBeInTheDocument();
    expect(screen.getByText(/^\d+ weak$/)).toBeInTheDocument();
    expect(screen.getByText('1 / 10 subjects')).toBeInTheDocument();
  });
  it('shows the empty state once all subjects are deleted', async () => {
    const subjects = await api.listSubjects();
    for (const s of subjects) await api.deleteSubject(s.id);
    renderPage();
    expect(await screen.findByText('Add your first subject')).toBeInTheDocument();
    expect(screen.getByText('Upload your lecture slides, notes and past papers. AURA will rank what to study first.')).toBeInTheDocument();
  });
});
