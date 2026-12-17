import { describe, it, expect } from 'vitest';
import { reportFailureText } from './reportErrors';

const serverError = (status, message, headers = {}) => ({
  response: { status, data: { message }, headers },
  errorMessage: message,
});

describe('reportFailureText', () => {
  it('hides the database text of a server failure and gives the trace reference', () => {
    const err = serverError(500, 'Report execution failed: bad SQL grammar [SELECT * FROM po]', { 'x-trace-id': 'abc123' });
    expect(reportFailureText(err)).toBe('The report could not be run (reference abc123).');
  });

  it('says only that the run failed when there is no trace reference', () => {
    expect(reportFailureText(serverError(503, 'Database unavailable'))).toBe('The report could not be run.');
  });

  it('keeps the server message of a refusal', () => {
    expect(reportFailureText(serverError(403, 'This report belongs to another role.')))
      .toBe('This report belongs to another role.');
  });

  it('uses the caller fallback and falls back to a plain error message', () => {
    expect(reportFailureText(serverError(500, 'x'), 'The P&L could not be loaded')).toBe('The P&L could not be loaded.');
    expect(reportFailureText(new Error('Not set up yet'))).toBe('Not set up yet');
  });
});
