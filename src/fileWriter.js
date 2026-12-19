import fs from 'fs';
import path from 'path';
import { createObjectCsvStringifier } from 'csv-writer';

// Column order is part of the public CSV format. Keep it stable:
// the dashboard, the legacy UI and downstream spreadsheets rely on it.
export const CSV_HEADER = [
  { id: 'title', title: 'Title' },
  { id: 'company', title: 'Company' },
  { id: 'location', title: 'Location' },
  { id: 'link', title: 'Link' },
  { id: 'techStack', title: 'TechStack' },
  { id: 'listedAt', title: 'ListedAt' },
  { id: 'scrapedAt', title: 'ScrapedAt' },
  { id: 'seniority', title: 'SeniorityHint' },
  { id: 'isEntryLevel', title: 'IsEntryLevel' }
];

export function buildCsvString(records) {
  const stringifier = createObjectCsvStringifier({ header: CSV_HEADER });
  // UTF-8 BOM for Excel compatibility, followed by a real header row.
  // (Previously the BOM was written first and csv-writer was used in append
  // mode, which silently dropped the header row and glued the BOM to the
  // first field — breaking quoting when a title contained a comma.)
  return '﻿' + stringifier.getHeaderString() + stringifier.stringifyRecords(records);
}

export async function writeCsv(records, outputDir, { suffix = '' } = {}) {
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const safeSuffix = String(suffix || '').replace(/[^a-z0-9-]/gi, '');
  const filename = `linkedin-jobs-${timestamp}${safeSuffix ? `-${safeSuffix}` : ''}.csv`;
  const targetPath = path.resolve(outputDir, filename);
  fs.writeFileSync(targetPath, buildCsvString(records), 'utf-8');
  return targetPath;
}

export function writeJson(records, outputDir) {
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const filename = `linkedin-jobs-${timestamp}.json`;
  const targetPath = path.resolve(outputDir, filename);
  fs.writeFileSync(targetPath, JSON.stringify(records, null, 2), 'utf-8');
  return targetPath;
}
