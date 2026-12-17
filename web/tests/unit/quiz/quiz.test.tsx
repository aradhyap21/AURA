import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Suspense } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  usePathname: () => '/x',
  useSearchParams: () => new URLSearchParams(),
}));

import { setupMockApi } from '../helpers/mockServer';
import { AuthProvider } from '@/lib/auth/auth';
import { Toaster } from '@/components/ui/sonner';
import QuizPage from '@/app/app/subjects/[subjectId]/topics/[topicId]/quiz/[quizId]/page';
import { api } from '@/lib/api/client';
import { loadState } from '@/mocks/db';

setupMockApi('demo-student');

const correctIndexOf = (qid: string) => loadState('demo-student').questions.find((q) => q.id === qid)!.correctIndex;

async function renderQuiz(quizId: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  let r!: ReturnType<typeof render>;
  await act(async () => {
    r = render(
      <QueryClientProvider client={client}><AuthProvider>
        <Toaster />
        <Suspense fallback={null}><QuizPage params={Promise.resolve({ subjectId: 'sub_os', topicId: 'top_paging', quizId })} /></Suspense>
      </AuthProvider></QueryClientProvider>,
    );
  });
  return r;
}

const start = async (mode: 'quiz' | 'placement' = 'quiz') => (await api.startQuiz('top_paging', mode));
const check = () => screen.getByRole('button', { name: 'Check answer' });
const pickWith = async (optionLetter: string, conf: string) => {
  await userEvent.keyboard(optionLetter);
  await userEvent.keyboard(conf);
};

describe('Quiz page', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.localStorage.setItem('aura-demo-user', JSON.stringify({ id: 'demo-student', name: 'Demo Student', email: 'demo@aura.local' }));
  });

  it('enables Check answer only with an option and a confidence', async () => {
    const s = await start();
    await renderQuiz(s.id);
    await screen.findByText('1 / 10');
    expect(check()).toBeDisabled();
    await userEvent.click(screen.getAllByRole('radio')[0]);
    expect(check()).toBeDisabled();
    await userEvent.click(screen.getByRole('radio', { name: 'Sure' }));
    expect(check()).toBeEnabled();
  });

  it('works by keyboard alone and records a double Enter once', async () => {
    const s = await start();
    await renderQuiz(s.id);
    await screen.findByText('1 / 10');
    await userEvent.keyboard('b');
    await userEvent.keyboard('4');
    await userEvent.keyboard('{Enter}{Enter}{Enter}');
    expect(await screen.findByRole('button', { name: /Next question/ })).toBeInTheDocument();
    expect((await api.getQuiz(s.id)).answers).toHaveLength(1);
    expect(await screen.findByText('1 / 10')).toBeInTheDocument();
  });

  it('keeps A-D and 1-5 shortcuts working after mouse clicks on the controls', async () => {
    const s = await start();
    await renderQuiz(s.id);
    await screen.findByText('1 / 10');
    await userEvent.click(screen.getAllByRole('radio')[1]);
    await userEvent.keyboard('4');
    expect(screen.getByRole('radio', { name: 'Sure' })).toBeChecked();
    await userEvent.keyboard('c');
    expect(screen.getAllByRole('radio')[2]).toBeChecked();
  });

  it('Shift+Enter neither submits nor advances', async () => {
    const s = await start();
    await renderQuiz(s.id);
    await screen.findByText('1 / 10');
    await userEvent.keyboard('b4');
    await userEvent.keyboard('{Shift>}{Enter}{/Shift}');
    expect((await api.getQuiz(s.id)).answers).toHaveLength(0);
    expect(check()).toBeEnabled();
  });

  it('Shift+B selects option B and Shift+4 sets confidence', async () => {
    const s = await start();
    await renderQuiz(s.id);
    await screen.findByText('1 / 10');
    await userEvent.keyboard('{Shift>}B{/Shift}');
    expect(screen.getAllByRole('radio')[1]).toBeChecked();
    await userEvent.keyboard('{Shift>}4{/Shift}');
    expect(screen.getByRole('radio', { name: 'Sure' })).toBeChecked();
  });

  it('during review only the picked option has aria-checked true', async () => {
    const s = await start();
    await renderQuiz(s.id);
    await screen.findByText('1 / 10');
    const wrong = (correctIndexOf(s.current!.id) + 1) % 4;
    await pickWith('abcd'[wrong], '3');
    await userEvent.keyboard('{Enter}');
    await screen.findByRole('button', { name: /Next question/ });
    const checked = screen.getAllByRole('radio').filter((r) => r.getAttribute('aria-checked') === 'true');
    expect(checked).toHaveLength(1);
    expect(checked[0]).toBe(screen.getAllByRole('radio')[wrong]);
    expect(screen.getByText('(Correct answer)')).toBeInTheDocument();
  });

  it('moves focus to the results heading after the last question', async () => {
    const s = await start('placement');
    await renderQuiz(s.id);
    for (let i = 0; i < 4; i++) {
      const cur = (await api.getQuiz(s.id)).current!;
      await screen.findByText(cur.text);
      await pickWith('abcd'[correctIndexOf(cur.id)], '4');
      await userEvent.keyboard('{Enter}');
      await userEvent.click(await screen.findByRole('button', { name: /Next question|See results/ }));
    }
    const h = await screen.findByRole('heading', { name: /You start at / });
    await waitFor(() => expect(document.activeElement).toBe(h));
  });

  it('Shift+4 sets confidence 4 via the physical key code', async () => {
    const s = await start();
    await renderQuiz(s.id);
    await screen.findByText('1 / 10');
    fireEvent.keyDown(document.body, { key: '$', code: 'Digit4', shiftKey: true });
    expect(screen.getByRole('radio', { name: 'Sure' })).toBeChecked();
    fireEvent.keyDown(document.body, { key: 'C', code: 'KeyC', shiftKey: true });
    expect(screen.getAllByRole('radio')[2]).toBeChecked();
  });

  it('letters follow the typed character on AZERTY, digits the physical key', async () => {
    const s = await start();
    await renderQuiz(s.id);
    await screen.findByText('1 / 10');
    // AZERTY: the key labelled "A" sits where QWERTY has Q.
    fireEvent.keyDown(document.body, { key: 'a', code: 'KeyQ' });
    expect(screen.getAllByRole('radio')[0]).toBeChecked();
    // The physical QWERTY "A" position types "q" on AZERTY: it must not pick option A again or anything else.
    fireEvent.keyDown(document.body, { key: 'd', code: 'KeyD' });
    fireEvent.keyDown(document.body, { key: 'q', code: 'KeyA' });
    expect(screen.getAllByRole('radio')[3]).toBeChecked();
    // AZERTY digits need Shift; unshifted the top row types "'" for Digit4. The physical key still means 4.
    fireEvent.keyDown(document.body, { key: "'", code: 'Digit4' });
    expect(screen.getByRole('radio', { name: 'Sure' })).toBeChecked();
  });

  it('flags a confident wrong answer as a misconception', async () => {
    const s = await start();
    await renderQuiz(s.id);
    await screen.findByText('1 / 10');
    const wrong = (correctIndexOf(s.current!.id) + 1) % 4;
    await pickWith('abcd'[wrong], '5');
    await userEvent.keyboard('{Enter}');
    expect(await screen.findByText(/Misconception flagged: you were certain, but this is a common mix-up/)).toBeInTheDocument();
    expect(screen.getByText(/Your answer · Certain/)).toBeInTheDocument();
    expect(screen.getByText('Correct', { selector: 'span' })).toBeInTheDocument();
  });

  it('resumes on the next unanswered question after a remount', async () => {
    const s = await start();
    for (let i = 0; i < 3; i++) {
      const cur = (await api.getQuiz(s.id)).current!;
      await api.answer(s.id, { questionId: cur.id, optionIndex: 0, confidence: 3 });
    }
    const before = (await api.getQuiz(s.id)).current!;
    const { unmount } = await renderQuiz(s.id);
    expect(await screen.findByText('4 / 10')).toBeInTheDocument();
    expect(screen.getByText(before.text)).toBeInTheDocument();
    unmount();
    await renderQuiz(s.id);
    expect(await screen.findByText('4 / 10')).toBeInTheDocument();
    expect(screen.getByText(before.text)).toBeInTheDocument();
  });

  it('toasts when two confident correct answers move up a level', async () => {
    const s = await start();
    await renderQuiz(s.id);
    for (let i = 0; i < 2; i++) {
      const cur = (await api.getQuiz(s.id)).current!;
      await screen.findByText(cur.text);
      await pickWith('abcd'[correctIndexOf(cur.id)], '4');
      await userEvent.keyboard('{Enter}');
      if (i === 0) {
        await userEvent.click(await screen.findByRole('button', { name: /Next question/ }));
      }
    }
    expect(await screen.findByText('Up to Understand!')).toBeInTheDocument();
  });

  it('shows where a placement test starts', async () => {
    const s = await start('placement');
    await renderQuiz(s.id);
    for (let i = 0; i < 4; i++) {
      const cur = (await api.getQuiz(s.id)).current!;
      await screen.findByText(cur.text);
      await pickWith('abcd'[correctIndexOf(cur.id)], '4');
      await userEvent.keyboard('{Enter}');
      await userEvent.click(await screen.findByRole('button', { name: /Next question|See results/ }));
    }
    await waitFor(() => expect(screen.getByText(/You start at /)).toBeInTheDocument());
    expect(screen.getByRole('link', { name: /Start quiz at/ })).toBeInTheDocument();
  });

  it('does not hijack Enter on a focused link or while the source dialog is open', async () => {
    const s = await start();
    await renderQuiz(s.id);
    await screen.findByText('1 / 10');
    await userEvent.keyboard('b');
    await userEvent.keyboard('4');
    const leave = screen.getByRole('link', { name: /Leave quiz/ });
    leave.focus();
    await userEvent.keyboard('{Enter}');
    expect((await api.getQuiz(s.id)).answers).toHaveLength(0);
    screen.getByRole('heading', { level: 1 }).focus();
    await userEvent.keyboard('{Enter}');
    await screen.findByRole('button', { name: /Next question/ });
    await new Promise((r) => setTimeout(r, 450));
    await userEvent.click(screen.getByRole('button', { name: 'Open slide' }));
    await screen.findByRole('dialog');
    await userEvent.keyboard('{Enter}');
    expect(screen.getByRole('button', { name: /Next question/, hidden: true })).toBeInTheDocument();
    expect(screen.getByText('1 / 10')).toBeInTheDocument();
  });

  it('moves focus to the feedback after Check and to the question after Next', async () => {
    const s = await start();
    await renderQuiz(s.id);
    await screen.findByText('1 / 10');
    await userEvent.keyboard('a');
    await userEvent.keyboard('3');
    await userEvent.click(check());
    const next = await screen.findByRole('button', { name: /Next question/ });
    await waitFor(() => expect(document.activeElement?.textContent).toMatch(/Correct|Not quite/));
    await userEvent.click(next);
    expect(document.activeElement).toBe(screen.getByRole('heading', { level: 1 }));
  });
});
