const STACK_KEYWORDS = [
  // Languages
  'python',
  'java',
  'scala',
  'go',
  'golang',
  'javascript',
  'typescript',
  'sql',
  'bash',
  'shell',
  // Data/processing
  'spark',
  'pyspark',
  'hadoop',
  'hive',
  'trino',
  'presto',
  'athena',
  'databricks',
  'delta lake',
  'iceberg',
  'hudi',
  'airflow',
  'dagster',
  'dbt',
  'kafka',
  'flink',
  'beam',
  // Warehouses/lakes
  'snowflake',
  'bigquery',
  'redshift',
  'synapse',
  // Databases
  'postgres',
  'postgresql',
  'mysql',
  'mongodb',
  'cassandra',
  'dynamodb',
  'redis',
  // Cloud
  'aws',
  'azure',
  'gcp',
  's3',
  'emr',
  'glue',
  'lambda',
  'ecs',
  'eks',
  'dataproc',
  'dataflow',
  'pubsub',
  'eventhub',
  // Infra/devops
  'docker',
  'kubernetes',
  'terraform',
  'ansible',
  'jenkins',
  'github actions',
  'ci/cd'
];

/**
 * Finance, economics, accounting and business-analysis skills.
 * `name` is what gets stored in the CSV TechStack column (lowercase, no commas);
 * `aliases` are alternative phrasings that map to the same skill.
 */
const DOMAIN_SKILLS = [
  // Spreadsheets & BI
  { name: 'vba', aliases: ['excel vba', 'visual basic for applications'] },
  { name: 'power bi', aliases: ['powerbi'] },
  { name: 'tableau' },
  { name: 'looker' },
  { name: 'qlik', aliases: ['qlikview', 'qlik sense'] },
  { name: 'alteryx' },
  // Finance platforms & ERP
  { name: 'sap', aliases: ['sap s/4hana', 's/4hana', 'sap fico', 'sap fi/co'] },
  { name: 'oracle financials', aliases: ['oracle fusion', 'oracle ebs'] },
  { name: 'netsuite' },
  { name: 'workday' },
  { name: 'anaplan' },
  { name: 'hyperion', aliases: ['oracle hyperion'] },
  { name: 'quickbooks' },
  { name: 'xero' },
  { name: 'bloomberg', aliases: ['bloomberg terminal'] },
  { name: 'capital iq', aliases: ['capiq', 's&p capital iq'] },
  { name: 'factset' },
  { name: 'refinitiv', aliases: ['eikon', 'refinitiv eikon'] },
  // Statistics & econometrics tools
  { name: 'stata' },
  { name: 'eviews' },
  { name: 'sas' },
  { name: 'spss' },
  { name: 'matlab' },
  // Finance methods
  { name: 'financial modeling', aliases: ['financial modelling', 'financial models', 'financial model'] },
  { name: 'valuation', aliases: ['valuations'] },
  { name: 'dcf', aliases: ['discounted cash flow'] },
  { name: 'lbo', aliases: ['leveraged buyout'] },
  { name: 'm&a', aliases: ['mergers and acquisitions', 'mergers & acquisitions'] },
  { name: 'fp&a', aliases: ['financial planning and analysis', 'financial planning & analysis'] },
  { name: 'budgeting', aliases: ['budget planning'] },
  { name: 'forecasting', aliases: ['financial forecasting'] },
  { name: 'variance analysis' },
  { name: 'p&l', aliases: ['profit and loss', 'profit & loss'] },
  { name: 'financial reporting' },
  { name: 'management reporting' },
  { name: 'cash flow', aliases: ['cash flow management', 'cash management'] },
  { name: 'treasury', aliasesOnly: true, aliases: ['treasury management', 'treasury operations', 'corporate treasury'] },
  { name: 'fixed income' },
  { name: 'derivatives' },
  { name: 'portfolio management' },
  { name: 'asset management' },
  { name: 'credit risk' },
  { name: 'market risk' },
  { name: 'liquidity risk' },
  { name: 'risk management' },
  { name: 'basel', aliases: ['basel iii', 'basel iv'] },
  { name: 'aml', aliases: ['anti-money laundering', 'anti money laundering'] },
  { name: 'kyc', aliases: ['know your customer'] },
  { name: 'esg' },
  // Accounting & standards
  { name: 'ifrs' },
  { name: 'gaap', aliases: ['us gaap', 'u.s. gaap'] },
  // Generic words in tech postings ("audit logs", "regression testing"): only specific phrasings count
  { name: 'audit', aliasesOnly: true, aliases: ['auditing', 'internal audit', 'external audit', 'financial audit', 'audit and assurance', 'statutory audit'] },
  { name: 'reconciliation', aliases: ['reconciliations', 'account reconciliation'] },
  { name: 'month-end close', aliases: ['month end close', 'month-end closing', 'financial close'] },
  { name: 'tax', aliasesOnly: true, aliases: ['taxation', 'tax compliance', 'tax reporting', 'corporate tax', 'indirect tax', 'transfer pricing'] },
  // Economics & quantitative methods
  { name: 'econometrics', aliases: ['econometric'] },
  { name: 'macroeconomics', aliases: ['macroeconomic', 'macro-economic'] },
  { name: 'microeconomics', aliases: ['microeconomic'] },
  { name: 'time series', aliases: ['time-series'] },
  { name: 'regression', aliasesOnly: true, aliases: ['regression analysis', 'linear regression', 'logistic regression', 'regression models', 'regression modeling', 'regression modelling'] },
  { name: 'statistics', aliases: ['statistical analysis', 'statistical modeling', 'statistical modelling'] },
  { name: 'monte carlo', aliases: ['monte-carlo'] },
  { name: 'stochastic calculus' },
  { name: 'actuarial', aliases: ['actuarial science'] },
  { name: 'economic modeling', aliases: ['economic modelling', 'economic models'] },
  { name: 'policy analysis' },
  // Certifications
  { name: 'cfa', aliases: ['chartered financial analyst'] },
  { name: 'acca' },
  { name: 'cpa', aliases: ['certified public accountant'] },
  { name: 'cima' },
  { name: 'frm' }
];

function normalizeText(t) {
  return String(t || '')
    // LinkedIn descriptions often run sentences together ("US GAAP.Strong Excel"):
    // treat a period followed by a capitalised word as a sentence break
    .replace(/([A-Za-z0-9)])\.([A-Z][a-z])/g, '$1. $2')
    .toLowerCase()
    // keep & so terms like fp&a, m&a and p&l survive
    .replace(/[^\p{L}\p{N}+#./&\s-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function escapeRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const reCache = new Map();
function phraseRe(phrase) {
  const needle = normalizeText(phrase);
  if (!needle) return null;
  if (!reCache.has(needle)) {
    // Start: beginning, space or slash ("python/sql").
    // End: end, space or slash, or a trailing . or - followed by space/end ("... and SQL.").
    reCache.set(needle, new RegExp(`(?:^|[\\s/])${escapeRe(needle)}(?=$|[\\s/]|[.\\-](?:\\s|$))`, 'i'));
  }
  return reCache.get(needle);
}

function has(text, phrase) {
  const re = phraseRe(phrase);
  return re ? re.test(text) : false;
}

// "excel" is also a verb ("you will excel in..."), so require the product form.
function hasExcel(raw, text) {
  if (/\bExcel\b/.test(raw) && !/\bto Excel\b|\bExcel (?:in|at)\b/.test(raw)) return true;
  return ['ms excel', 'microsoft excel', 'advanced excel', 'excel skills', 'excel modeling', 'excel modelling', 'excel/'].some((p) => text.includes(p));
}

// "R" is a single letter: only count it as a standalone capital R near other analysis tools.
function hasR(raw, text) {
  if (/\b(?:rstudio|tidyverse|r programming|r language)\b/.test(text)) return true;
  if (!/(?:^|[\s,(/])R(?=$|[\s,)/;:]|\.\s)/.test(raw)) return false;
  return /\b(?:python|sql|stata|sas|matlab|spss|eviews|statistic|econometric|programming|quantitative)/.test(text);
}

export function extractTechStack(descriptionText) {
  const raw = String(descriptionText || '');
  const text = normalizeText(raw);
  if (!text) return [];

  const found = new Set();
  for (const kw of STACK_KEYWORDS) {
    if (has(text, kw)) found.add(kw);
  }
  if (hasExcel(raw, text)) found.add('excel');
  if (hasR(raw, text)) found.add('r');
  for (const skill of DOMAIN_SKILLS) {
    const phrases = skill.aliasesOnly ? skill.aliases : [skill.name, ...(skill.aliases || [])];
    if (phrases.some((p) => has(text, p))) found.add(skill.name);
  }

  return Array.from(found);
}
