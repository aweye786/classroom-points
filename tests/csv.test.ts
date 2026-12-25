import { describe, expect, it } from 'vitest';
import { csvCell, toCsv, weekCsv } from '../src/domain/csv';
import { award, run, sampleData } from './helpers';

describe('CSV', () => {
  it('quotes commas, quotes and line breaks', () => {
    expect(csvCell('a,b')).toBe('"a,b"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell('two\nlines')).toBe('"two\nlines"');
  });

  it('stops text being read as a spreadsheet formula', () => {
    expect(csvCell('=1+1')).toBe("'=1+1");
    expect(csvCell('+44')).toBe("'+44");
    expect(csvCell('-x')).toBe("'-x");
    expect(csvCell('@cmd')).toBe("'@cmd");
    expect(csvCell('=HYPERLINK("x","y")')).toBe(`"'=HYPERLINK(""x"",""y"")"`);
  });

  it('leaves negative numbers as numbers', () => {
    expect(csvCell(-3)).toBe('-3');
  });

  it('uses CRLF line endings', () => {
    expect(toCsv([['a'], ['b']])).toBe('a\r\nb\r\n');
  });

  it('writes a weekly summary with a row per pupil and a group total', () => {
    const data = run(sampleData(), [
      { type: 'renameGroup', groupId: 'g1', name: '=Group' },
      award(['p1', 'p2']),
      award(['p1'], 'reminder'),
    ]);
    expect(weekCsv(data, data.groups[0]!, '2026-01-05').split('\r\n')).toEqual([
      'Group,Week starting,Pupil,Mon 2026-01-05,Tue 2026-01-06,Wed 2026-01-07,Thu 2026-01-08,Fri 2026-01-09,Sat 2026-01-10,Sun 2026-01-11,Points,Positive awards,Support notes',
      "'=Group,2026-01-05,Pupil A,1,0,0,0,0,0,0,1,1,1",
      "'=Group,2026-01-05,Pupil B,1,0,0,0,0,0,0,1,1,0",
      "'=Group,2026-01-05,Whole group,2,0,0,0,0,0,0,2,2,1",
      '',
    ]);
  });
});
