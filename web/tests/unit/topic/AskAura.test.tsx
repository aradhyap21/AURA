import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { setupMockApi, BASE } from '../helpers/mockServer';
import { AskAura } from '@/components/topic/AskAura';
import { loadState, saveState } from '@/mocks/db';

setupMockApi('u1');
const TOPIC = 'top_cpu_scheduling';

const mount = async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  let r!: ReturnType<typeof render>;
  await act(async () => { r = render(<QueryClientProvider client={client}><AskAura topicId={TOPIC} /></QueryClientProvider>); });
  return r;
};
const ask = async (q: string) => {
  const box = screen.getByRole('textbox', { name: 'Your question' });
  await userEvent.type(box, q);
  await userEvent.keyboard('{Enter}');
};

describe('AskAura', () => {
  beforeEach(() => window.sessionStorage.clear());

  it('streams a reply labelled From your notes', async () => {
    await mount();
    await ask('What is starvation?');
    expect(await screen.findByText('From your notes', {}, { timeout: 4000 })).toBeInTheDocument();
    const log = screen.getByRole('log');
    expect(log.textContent!.replace('From your notes', '').length).toBeGreaterThan('What is starvation?'.length + 20);
    expect(await screen.findByText(/1 \/ 50 today/)).toBeInTheDocument();
  });

  it('labels unrelated answers as General knowledge when strict is off', async () => {
    await mount();
    await userEvent.click(screen.getByRole('checkbox', { name: 'Only answer from my notes' }));
    await ask('Who won the 1998 world cup?');
    expect(await screen.findByText('General knowledge', {}, { timeout: 4000 })).toBeInTheDocument();
  });

  it('shows the limit message and removes the input at 50', async () => {
    const s = loadState('u1');
    s.ask = { date: BASE.toISOString().slice(0, 10), count: 50 };
    saveState(s);
    await mount();
    expect(await screen.findByText(/You've used today's 50 questions/)).toBeInTheDocument();
    expect(screen.queryByRole('textbox')).toBeNull();
  });

  it('keeps history after remount', async () => {
    const first = await mount();
    await ask('What is starvation?');
    await screen.findByText('From your notes', {}, { timeout: 4000 });
    first.unmount();
    await mount();
    expect(screen.getByText('What is starvation?')).toBeInTheDocument();
    expect(screen.getByText('From your notes')).toBeInTheDocument();
  });

  it('Stop aborts the stream and keeps no empty AURA bubble', async () => {
    const abortSpy = vi.spyOn(AbortController.prototype, 'abort');
    await mount();
    await ask('What is starvation?');
    await userEvent.click(await screen.findByRole('button', { name: 'Stop' }));
    expect(abortSpy).toHaveBeenCalled();
    await screen.findByRole('button', { name: 'Send' });
    const stored = JSON.parse(window.sessionStorage.getItem(`aura-ask-${TOPIC}`) ?? '[]') as { role: string; text: string }[];
    expect(stored.every((m) => m.text !== '')).toBe(true);
    abortSpy.mockRestore();
  });
});
