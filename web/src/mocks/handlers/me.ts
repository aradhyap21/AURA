import { http, HttpResponse } from 'msw';
import { LIMITS } from '@/lib/learning/limits';
import type { Usage } from '@/lib/api/types';
import { resetState } from '../db';
import { now, withUser } from './context';

export const meHandlers = [
  http.get('*/api/me/usage', withUser((c) => {
    const today = now().toISOString().slice(0, 10);
    const usage: Usage = {
      subjects: c.state.subjects.length,
      askToday: c.state.ask.date === today ? c.state.ask.count : 0,
      limits: LIMITS,
    };
    return HttpResponse.json(usage);
  })),

  http.delete('*/api/me', withUser((c) => {
    resetState(c.userId);
    return new HttpResponse(null, { status: 204 });
  })),
];
