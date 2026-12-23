import type { ApiErrorBody, PreflightIssue } from '@duel/shared';
import type { FastifyReply } from 'fastify';

export interface IdParams {
  Params: { id: string };
}

/** Answers a request with an error the page can show. */
export function fail(
  reply: FastifyReply,
  status: number,
  error: string,
  message: string,
  issues?: PreflightIssue[],
) {
  const body: ApiErrorBody = issues ? { error, message, issues } : { error, message };
  return reply.code(status).send(body);
}
