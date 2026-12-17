import type { RequestHandler } from 'msw';
import { askHandlers } from './ask';
import { fileHandlers } from './files';
import { meHandlers } from './me';
import { planHandlers } from './plan';
import { quizHandlers } from './quiz';
import { subjectHandlers } from './subjects';
import { topicHandlers } from './topics';
import { writtenHandlers } from './written';

export const handlers: RequestHandler[] = [...meHandlers, ...subjectHandlers, ...fileHandlers, ...topicHandlers,
  ...quizHandlers, ...writtenHandlers, ...planHandlers, ...askHandlers,
];
