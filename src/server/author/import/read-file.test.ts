import { describe, expect, it } from 'vitest';

import { IMPORT_LIMITS } from '@/shared/model';

import { readImportFile } from './read-file';
import { importRequest } from './testing/import-world';

const csv = (text: string) => readImportFile(importRequest('f.csv', 'csv', text));
const json = (value: unknown) =>
  readImportFile(importRequest('f.json', 'json', JSON.stringify(value)));

describe('a CSV file', () => {
  it('holds the records of the kind its header names', () => {
    const uuid = '11111111-1111-4111-8111-111111111111';
    const sheets = {
      sources: `sourceId,kind,title\n${uuid},book,A book`,
      entities: 'slug,entityType,names.english\na,person,A',
      events: 'slug,title\na,An event',
      participations: 'entity,event,roleKey\na,b,leader',
      rules: `ruleId,rule\n${uuid},"{}"`,
    } as const;
    for (const [section, sheet] of Object.entries(sheets)) {
      const read = csv(sheet);
      expect(read.errors).toEqual([]);
      const { records } = read;
      const counts = {
        sources: records.sources.length,
        entities: records.entities.length,
        events: records.events.length,
        participations: records.participations.length,
        rules: records.rules.length,
      };
      expect(Object.entries(counts).filter(([, count]) => count === 1)).toEqual([[section, 1]]);
    }
  });

  it('refuses a sheet whose columns say nothing about its records', () => {
    expect(csv('a,b\n1,2').errors[0]?.message).toContain('does not say what the records are');
  });

  it('reads a quoted cell with commas and line breaks, a byte order mark, and a semicolon delimiter', () => {
    const quoted = csv('﻿slug,entityType,names.english,summary\nali,person,ʿAlī,"One, two\nthree"');
    expect(quoted.errors).toEqual([]);
    expect(quoted.records.entities[0]).toEqual({
      row: 2,
      record: {
        slug: 'ali',
        entityType: 'person',
        names: { english: 'ʿAlī' },
        summary: 'One, two\nthree',
      },
    });
    const semicolons = csv('slug;entityType;names.english\nali;person;ʿAlī');
    expect(semicolons.records.entities).toHaveLength(1);
  });

  it('reads lists, booleans, numbers, and JSON from the columns that hold them', () => {
    const sheet = csv(
      'entity,event,roleKey,editorialOrder,impliedRulesEnabled,sourceIds,headline\n' +
        'a,b,leader,4,false,"11111111-1111-4111-8111-111111111111; 22222222-2222-4222-8222-222222222222",\n',
    );
    expect(sheet.errors).toEqual([]);
    expect(sheet.records.participations[0]?.record).toEqual({
      entity: 'a',
      event: 'b',
      roleKey: 'leader',
      editorialOrder: 4,
      impliedRulesEnabled: false,
      sourceIds: ['11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222'],
      headline: null,
    });
    const rules = csv('ruleId,rule\n11111111-1111-4111-8111-111111111111,"{""kind"":""before""}"');
    expect(rules.records.rules[0]?.record.rule).toEqual({ kind: 'before' });
    expect(csv('ruleId,rule\nx,{nope').errors[0]).toMatchObject({ row: 2, column: 'rule' });
  });

  it('leaves a column out as unchanged, and an empty cell as cleared only where that means something', () => {
    const sheet = csv('slug,entityType,summary,isOngoing\nali,person,,\n');
    expect(sheet.records.entities[0]?.record).toEqual({
      slug: 'ali',
      entityType: 'person',
      summary: null,
    });
  });
});

describe('a JSON file', () => {
  it('numbers each record by its place in its list', () => {
    const file = json({
      entities: [
        { slug: 'a', entityType: 'person' },
        { slug: 'b', entityType: 'person' },
      ],
    });
    expect(file.records.entities.map(({ row }) => row)).toEqual([1, 2]);
  });

  it('refuses a field it does not know, so a misspelled column is never ignored', () => {
    const file = json({ entities: [{ slug: 'a', entityType: 'person', sumary: 'x' }] });
    expect(file.errors).toEqual([
      {
        section: 'entities',
        row: 1,
        column: 'sumary',
        message: 'There is no column or field named “sumary”.',
      },
    ]);
  });

  it('needs an id or a slug to match an entity or an event on', () => {
    expect(json({ entities: [{ entityType: 'person' }] }).errors[0]).toMatchObject({
      section: 'entities',
      row: 1,
      column: 'slug',
    });
    expect(json({ events: [{ title: 'x' }] }).errors[0]).toMatchObject({
      section: 'events',
      column: 'slug',
    });
  });

  it('refuses a file with more records than the limit, reading none of them', () => {
    const many = Array.from({ length: IMPORT_LIMITS.maxRecords + 1 }, (_, index) => ({
      slug: `e-${String(index)}`,
      entityType: 'person',
    }));
    const file = json({ entities: many });
    expect(file.errors).toHaveLength(1);
    expect(file.errors[0]?.message).toContain('at most 5000');
    expect(file.records.entities).toEqual([]);
  });
});
