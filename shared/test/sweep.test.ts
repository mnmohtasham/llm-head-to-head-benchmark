import { describe, expect, it } from 'vitest';
import { labelVotes, tallyVotes } from '../src/blind';
import { formatMsValue } from '../src/format';
import { redactText } from '../src/result';
import { normalizeBaseUrl } from '../src/url';

/** What the review of phase 25 found in the shared logic, each kept from coming back. */
describe('redaction', () => {
  it('takes the whole of a home folder whose name has a space', () => {
    expect(redactText('C:\\Users\\John Smith\\models\\q.gguf')).not.toContain('Smith');
    expect(redactText('/Users/Jane Doe/m/x.gguf')).not.toContain('Doe');
    expect(redactText('failed to open /home/mani/models/x.gguf')).toBe(
      'failed to open ~/models/x.gguf',
    );
  });

  it('takes the keys of other providers, and a host name in any case', () => {
    for (const key of [
      'hf_abcdefghijklmnopqrstuvwxyz012345',
      'gsk_abcdefghijklmnopqrstuvwxyz012345',
      'xai-abcdefghijklmnopqrstuvwxyz012345',
    ]) {
      expect(redactText(`key ${key} refused`)).toBe('key <key> refused');
    }
    expect(redactText('Authorization: Bearer eyJhbGciOiJIUzI1NiJ9.e30.abc')).toBe(
      'Authorization: <key>',
    );
    expect(redactText('no route to MYBOX.local', ['mybox.local'])).toBe('no route to <address>');
  });
});

describe('the blind tally', () => {
  it('tells two machines with the same model apart', () => {
    const status = { activeModel: 'm', quant: 'Q4' };
    const session = {
      machines: [
        { id: 'a', name: 'Linux', color: '#fff' },
        { id: 'b', name: 'Mac', color: '#000' },
      ],
      provenance: [
        { machineId: 'a', statusBefore: status },
        { machineId: 'b', statusBefore: status },
      ],
      votes: [
        { round: 0, left: 'a', right: 'b', choice: 'left' as const, at: '' },
        { round: 1, left: 'a', right: 'b', choice: 'right' as const, at: '' },
        { round: 2, left: 'b', right: 'a', choice: 'tie' as const, at: '' },
      ],
    };
    // Before, both votes counted for one side of "m Q4 against m Q4".
    expect(tallyVotes(labelVotes(session as never))).toEqual([
      { a: 'm Q4 on Linux', b: 'm Q4 on Mac', winsA: 1, winsB: 1, ties: 1, pages: false },
    ]);
  });
});

describe('a machine address', () => {
  it('is refused when it is digits and dots but not an IP address', () => {
    for (const typed of ['8888', '192.168.1', '0x7f.1', '10.0.0']) {
      expect(normalizeBaseUrl(typed).ok, typed).toBe(false);
    }
    expect(normalizeBaseUrl('http:\\\\host').ok).toBe(false);
    expect(normalizeBaseUrl('h\th').ok).toBe(false);
  });

  it('still takes every address it took before', () => {
    expect(normalizeBaseUrl('192.168.1.10')).toMatchObject({ ok: true });
    expect(normalizeBaseUrl('192.168.1.10:8888')).toMatchObject({ ok: true });
    expect(normalizeBaseUrl('mac.local')).toMatchObject({ ok: true });
    expect(normalizeBaseUrl('http://mac.local:8888/v1/')).toMatchObject({
      ok: true,
      url: 'http://mac.local:8888',
    });
    expect(normalizeBaseUrl('https://abc.trycloudflare.com/')).toMatchObject({ ok: true });
    expect(normalizeBaseUrl('::1')).toMatchObject({ ok: true });
    expect(normalizeBaseUrl('localhost:1234')).toMatchObject({ ok: true });
    expect(normalizeBaseUrl('box2')).toMatchObject({ ok: true });
  });
});

describe('a time', () => {
  it('picks its unit after rounding', () => {
    expect(formatMsValue(9.94)).toBe('9.9 ms');
    expect(formatMsValue(9.96)).toBe('10 ms');
    expect(formatMsValue(10)).toBe('10 ms');
    expect(formatMsValue(9999.4)).toBe('9999 ms');
    expect(formatMsValue(9999.6)).toBe('10.0 s');
    expect(formatMsValue(0)).toBe('0.0 ms');
  });
});
