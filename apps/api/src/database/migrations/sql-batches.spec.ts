import { describe, expect, it } from 'vitest';
import { BOM, splitSqlBatches } from './sql-batches.js';

describe('splitSqlBatches', () => {
  it('splits on GO lines regardless of case and whitespace', () => {
    const script = 'SELECT 1;\nGO\nSELECT 2;\n  go  \nSELECT 3;';
    expect(splitSqlBatches(script)).toEqual(['SELECT 1;', 'SELECT 2;', 'SELECT 3;']);
  });

  it('handles CRLF line endings and a trailing comment after GO', () => {
    const script = 'SELECT 1;\r\nGO -- end of batch\r\nSELECT 2;\r\n';
    expect(splitSqlBatches(script)).toEqual(['SELECT 1;', 'SELECT 2;']);
  });

  it('does not split on GO inside an identifier or statement', () => {
    const script = 'SELECT 1 AS GOAL;\nCREATE TABLE GOODS (id INT);';
    expect(splitSqlBatches(script)).toHaveLength(1);
  });

  it('drops empty and comment-only batches', () => {
    const script = '-- header\nGO\n\nGO\n/* note */\nGO\nSELECT 1;\nGO\n';
    expect(splitSqlBatches(script)).toEqual(['SELECT 1;']);
  });

  it('strips a UTF-8 BOM', () => {
    expect(BOM.charCodeAt(0)).toBe(0xfeff);
    expect(splitSqlBatches(`${BOM}SELECT 1;`)).toEqual(['SELECT 1;']);
  });
});
