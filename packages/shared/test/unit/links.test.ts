import { describe, expect, it } from 'vitest';
import { listFileIds, listLinks, withFile, withLink, withoutFile, withoutLink } from '../../src/links.js';

describe('links and attachments in item data', () => {
  it('adds a link once and removes it', () => {
    const a = withLink({}, 'x', 'policy');
    expect(withLink(a, 'x', 'policy')).toBe(a);
    expect(listLinks(a)).toEqual([{ itemId: 'x', kind: 'policy' }]);
    expect(listLinks(withoutLink(a, 'x'))).toEqual([]);
  });
  it('keeps other data when attaching files', () => {
    const d = withFile({ dueDate: '2027-01-01' }, 'f1');
    expect(d).toEqual({ dueDate: '2027-01-01', fileIds: ['f1'] });
    expect(withFile(d, 'f1')).toBe(d);
    expect(listFileIds(withoutFile(d, 'f1'))).toEqual([]);
  });
  it('ignores junk', () => {
    expect(listLinks({ links: 'nope' })).toEqual([]);
    expect(listFileIds({ fileIds: [1, 'a'] })).toEqual(['a']);
  });
});
