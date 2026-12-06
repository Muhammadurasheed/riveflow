import createClient from 'openapi-fetch';
import type { paths } from './schema';

const baseUrl = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';

export const apiClient = createClient<paths>({
  baseUrl,
});
