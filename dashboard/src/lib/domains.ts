/**
 * Job domain from the title: transparent keyword rules, first match wins.
 *
 * Order matters. Data, ML and engineering roles come first so "Data Engineer, Finance"
 * or "Quant Infrastructure Engineer" stay technical roles; finance and economics come
 * before the generic "Analytics & BI" rule so "Financial Analyst" lands in Finance.
 */
export const DOMAIN_RULES: [string, RegExp][] = [
  // Technical roles first, so tech jobs at banks or finance teams stay technical
  ['Data engineering', /data (engineer|platform|pipeline|infrastructure|integration|warehouse)|\bdata\b[^,|(]*\bengineer|analytics engineer|\betl\b|\belt\b|big data|\b(py)?spark\b|databricks|snowflake|airflow|kafka/i],
  ['ML & AI', /machine learning|\bml\b|\bai\b|artificial intelligence|deep learning|\bllm|\bnlp\b|computer vision|mlops/i],
  ['Data science', /data scien|scientist/i],
  ['Software engineering', /software|developer|backend|back-end|frontend|front-end|full[\s-]?stack|programmer|\bsde\b/i],
  ['Cloud & DevOps', /cloud|devops|\bsre\b|site reliability|platform engineer|infrastructure/i],
  ['Database', /database|\bdba\b|sql developer/i],
  // Engineers in BI and analytics (e.g. "BI Engineer")
  ['Analytics & BI', /^(?=.*\bengineer)(?=.*(\bbi\b|business intelligence|analytic|reporting|insight|power bi|tableau))/i],
  // Any other engineer title ("Quant Infrastructure Engineer", "Trading Engineer")
  ['Software engineering', /\bengineer(ing)?\b/i],
  // Finance and economics
  ['Risk & quant', /\brisk\b|\bquant|actuar|credit analyst|compliance analyst|\baml\b|\bkyc\b/i],
  ['Investment & banking', /\binvest(ment|ments|ing|or|ors)?\b|equity research|private equity|venture capital|\bm&a\b|mergers|banking|banker|portfolio|asset manag|wealth|\btrader\b|\btrading\b|capital markets|fixed income/i],
  ['Economics & policy', /econom|policy analyst|public policy/i],
  ['Accounting & audit', /account(ant|ing)|audit|\btax\b|bookkeep|payroll|controller|accounts (payable|receivable)|\bcpa\b|\bacca\b/i],
  ['Finance & FP&A', /financ|fp&a|fp & a|\bbudget|treasury|\bcfo\b|controlling|business partner/i],
  // Generic analysis roles after finance, so "Financial Analyst" counts as finance
  ['Analytics & BI', /analyt|\bbi\b|business intelligence|power bi|tableau|reporting|insight/i],
  ['Management', /manager|director|head of|\bvp\b|\blead\b/i]
];

export const DOMAINS = [...new Set(DOMAIN_RULES.map(([name]) => name)), 'Other'];

export const FINANCE_DOMAINS = ['Finance & FP&A', 'Investment & banking', 'Risk & quant', 'Accounting & audit', 'Economics & policy'];

export function jobDomain(title: string): string {
  for (const [name, re] of DOMAIN_RULES) if (re.test(title)) return name;
  return 'Other';
}
