import { apiApp } from '../../../lib/server/api';
import type { RequestHandler } from './$types';

export const fallback: RequestHandler = ({ request }) => apiApp.fetch(request);
