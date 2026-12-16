import type { RequestHandler } from 'msw';
import { fileHandlers } from './files';
import { meHandlers } from './me';
import { subjectHandlers } from './subjects';
import { topicHandlers } from './topics';

export const handlers: RequestHandler[] = [...meHandlers, ...subjectHandlers, ...fileHandlers, ...topicHandlers];
