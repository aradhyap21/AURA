import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  usePathname: () => '/app/subjects/new',
  useSearchParams: () => new URLSearchParams(),
}));

import { setupNodeFormData } from '../helpers/formdata';
import { setupMockApi } from '../helpers/mockServer';
import { AuthProvider } from '@/lib/auth/auth';
import { api } from '@/lib/api/client';
import NewSubjectPage from '@/app/app/subjects/new/page';

setupMockApi('demo-student');

const renderPage = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}><AuthProvider><NewSubjectPage /></AuthProvider></QueryClientProvider>);
};
const file = setupNodeFormData();

describe('New subject page', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/');
    window.localStorage.setItem('aura-demo-user', JSON.stringify({ id: 'demo-student', name: 'Demo Student', email: 'demo@aura.local' }));
  });
  it('validates the name without calling the API', async () => {
    renderPage();
    await userEvent.click(screen.getByRole('button', { name: 'Create subject' }));
    expect(await screen.findByText('Give your subject a name.')).toBeInTheDocument();
    expect(screen.queryByText('Reading your files…')).not.toBeInTheDocument();
  });
  it('creates the subject, uploads 2 files and shows them processing; paper name defaults to Past paper', async () => {
    renderPage();
    await userEvent.type(screen.getByLabelText('Subject name'), 'Networks');
    fireEvent.drop(screen.getByTestId('dropzone'), { dataTransfer: { files: [file('OS End-sem 2024.pdf'), file('lecture-1.pdf')] } });
    expect(screen.getByLabelText('Role for OS End-sem 2024.pdf')).toHaveValue('past_paper');
    expect(screen.getByLabelText('Role for lecture-1.pdf')).toHaveValue('material');
    await userEvent.click(screen.getByRole('button', { name: 'Create subject' }));
    await waitFor(() => expect(screen.getAllByTestId('file-row')).toHaveLength(2));
    expect(within(screen.getByRole('region', { name: 'Processing' })).getByText('Reading your files…')).toBeInTheDocument();
  });
  it('shows one processing row and one rejection when the server rejects one of two files', async () => {
    const real = api.uploadFiles;
    vi.spyOn(api, 'uploadFiles').mockImplementation(async (id, items) => {
      if (items[0].file.name === 'b.pdf') return { accepted: [], rejected: [{ name: 'b.pdf', reason: 'This subject has reached 300 pages/slides.' }] };
      return real(id, items);
    });
    renderPage();
    await userEvent.type(screen.getByLabelText('Subject name'), 'Networks');
    fireEvent.drop(screen.getByTestId('dropzone'), { dataTransfer: { files: [file('a.pdf'), file('b.pdf')] } });
    await userEvent.click(screen.getByRole('button', { name: 'Create subject' }));
    await waitFor(() => expect(screen.getAllByTestId('file-row')).toHaveLength(1));
    expect(await screen.findByText('This subject has reached 300 pages/slides.')).toBeInTheDocument();
    vi.restoreAllMocks();
  });
  it('prefills and locks the form from the saved subject when ?subject= is present after a reload', async () => {
    const sub = await api.createSubject({ name: 'Networks', examDate: '2026-12-01', examType: 'End-sem' });
    window.history.replaceState(null, '', `/?subject=${sub.id}`);
    renderPage();
    await waitFor(() => expect(screen.getByLabelText('Subject name')).toHaveValue('Networks'));
    expect(screen.getByLabelText('Subject name')).toBeDisabled();
    expect(screen.getByLabelText('Exam date')).toHaveValue('2026-12-01');
    expect(screen.getByLabelText('Exam type (optional)')).toHaveValue('End-sem');
    expect(screen.getByLabelText('Exam type (optional)')).toBeDisabled();
  });
});
