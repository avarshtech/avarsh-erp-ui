// Node-only: how far a request's customer comments have got, as the Customer Comments list and dialog label it.
//   npx vitest run src/pages/sample-request/comments/feedbackState.test.js
import { describe, test, expect } from 'vitest';
import { feedbackStateOf } from './feedbackState';

describe('a request\'s comment state', () => {
  test('is the server\'s feedbackState when the row carries one', () => {
    expect(feedbackStateOf({ status: 'DISPATCHED', feedbackState: 'NONE' })).toBe('NONE');
    expect(feedbackStateOf({ status: 'DISPATCHED', feedbackState: 'DRAFT' })).toBe('DRAFT');
    expect(feedbackStateOf({ status: 'APPROVED', feedbackState: 'RECORDED' })).toBe('RECORDED');
  });

  test('is read from the feedback record when there is no feedbackState', () => {
    expect(feedbackStateOf({ status: 'DISPATCHED' })).toBe('NONE');
    expect(feedbackStateOf({ status: 'DISPATCHED', feedback: { decision: null } })).toBe('DRAFT');
    expect(feedbackStateOf({ status: 'REJECTED', feedback: { decision: 'REJECTED' } })).toBe('RECORDED');
    expect(feedbackStateOf({ status: 'REVISION_REQUIRED', feedback: { decision: 'REVISION_REQUIRED' } }))
      .toBe('RECORDED');
  });

  test('is still a draft when a draft holds a decision but the request is open', () => {
    expect(feedbackStateOf({ status: 'DISPATCHED', feedbackState: 'RECORDED' })).toBe('DRAFT');
    expect(feedbackStateOf({ status: 'FEEDBACK_RECEIVED', feedback: { decision: 'APPROVED' } })).toBe('DRAFT');
  });
});
