import { describe, expect, it } from 'vitest';
import { labelVotes, tallyVotes } from '../src/blind';
import { formatMsValue } from '../src/format';
import { redactText } from '../src/result';
import { normalizeForWer, parseWav, wordErrorRate } from '../src/transcribe';
import { normalizeBaseUrl } from '../src/url';

/** What the review of phase 25 found in the shared logic, each kept from coming back. */
describe('word error rate', () => {
  it('counts the words of every script, not only a to z', () => {
    expect(normalizeForWer('Café déjà vu über naïve')).toEqual([
      'café',
      'déjà',
      'vu',
      'über',
      'naïve',
    ]);
    const russian = wordErrorRate('привет мир как дела', 'совсем другой текст тут');
    expect(russian.referenceWords).toBe(4);
    expect(russian.wer).toBe(1);
    expect(wordErrorRate('привет мир', 'привет мир').wer).toBe(0);
    // Scripts written without spaces are compared sign by sign.
    expect(normalizeForWer('你好世界')).toEqual(['你', '好', '世', '界']);
    expect(wordErrorRate('你好世界', '你好世间').wer).toBeCloseTo(0.25, 6);
  });

  it('reads 1,000 as one number', () => {
    expect(normalizeForWer('1,000 dollars')).toEqual(normalizeForWer('1000 dollars'));
    // A comma between words is still only punctuation.
    expect(normalizeForWer('one, two')).toEqual(['one', 'two']);
    expect(normalizeForWer('3,14')).toEqual(['three', 'fourteen']);
  });
});

describe('a WAV header', () => {
  it('that is cut off is not a WAV file, rather than an error', () => {
    const bytes = new Uint8Array(24);
    bytes.set(
      [...'RIFF'].map((c) => c.charCodeAt(0)),
      0,
    );
    bytes.set(
      [...'WAVEfmt '].map((c) => c.charCodeAt(0)),
      8,
    );
    new DataView(bytes.buffer).setUint32(16, 16, true);
    expect(parseWav(bytes)).toBeNull();
  });
});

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
      { a: 'm Q4 on Linux', b: 'm Q4 on Mac', winsA: 1, winsB: 1, ties: 1 },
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
