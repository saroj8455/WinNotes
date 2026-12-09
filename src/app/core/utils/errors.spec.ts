import { toUserMessage } from './errors';

describe('toUserMessage', () => {
  it('strips the Electron IPC prefix', () => {
    const err = new Error("Error invoking remote method 'notes:create': Error: Title is required");
    expect(toUserMessage(err)).toBe('Title is required');
  });

  it('keeps plain messages', () => {
    expect(toUserMessage(new Error('Disk full'))).toBe('Disk full');
  });

  it('handles non-Error values', () => {
    expect(toUserMessage('boom')).toBe('boom');
    expect(toUserMessage(undefined)).toBe('Unknown error');
  });
});
