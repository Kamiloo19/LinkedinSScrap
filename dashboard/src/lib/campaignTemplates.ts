import type { Campaign } from './types';

export interface CampaignTemplate {
  id: string;
  label: string;
  description: string;
  fields: Pick<Campaign, 'keywords' | 'keywordVariants' | 'includeKeywords' | 'excludeKeywords' | 'timePosted' | 'resultsPerSession' | 'enrichJobDetails'>;
}

// Starting points only: every field stays editable in the form.
// Five variants or fewer keeps each run to a reasonable number of LinkedIn searches.
const base = { includeKeywords: [], excludeKeywords: [], timePosted: 'past24h' as const, resultsPerSession: 40, enrichJobDetails: true };

export const CAMPAIGN_TEMPLATES: CampaignTemplate[] = [
  {
    id: 'finance',
    label: 'Financial analyst',
    description: 'Corporate finance and business finance analysts',
    fields: { ...base, keywords: 'financial analyst', keywordVariants: ['financial analyst', 'finance analyst', 'corporate finance analyst', 'business finance analyst'] }
  },
  {
    id: 'fpa',
    label: 'FP&A and budgeting',
    description: 'Planning, budgeting, forecasting and finance business partners',
    fields: { ...base, keywords: 'fp&a analyst', keywordVariants: ['fp&a analyst', 'financial planning analyst', 'budget analyst', 'finance business partner'] }
  },
  {
    id: 'investment',
    label: 'Investment and banking',
    description: 'Investment, equity research, private equity and M&A',
    fields: { ...base, keywords: 'investment analyst', keywordVariants: ['investment analyst', 'investment banking analyst', 'equity research analyst', 'private equity analyst', 'm&a analyst'] }
  },
  {
    id: 'risk',
    label: 'Risk and quant',
    description: 'Credit and market risk, quantitative and actuarial roles',
    fields: { ...base, keywords: 'risk analyst', keywordVariants: ['risk analyst', 'credit risk analyst', 'market risk analyst', 'quantitative analyst', 'actuarial analyst'] }
  },
  {
    id: 'economics',
    label: 'Economics and policy',
    description: 'Economists, economic research and policy analysis',
    fields: { ...base, timePosted: 'pastWeek', keywords: 'economist', keywordVariants: ['economist', 'economic analyst', 'economic research analyst', 'policy analyst'] }
  },
  {
    id: 'accounting',
    label: 'Accounting and audit',
    description: 'Accountants, auditors and tax',
    fields: { ...base, keywords: 'accountant', keywordVariants: ['accountant', 'financial accountant', 'auditor', 'tax analyst'] }
  },
  {
    id: 'finance-data',
    label: 'Finance + data',
    description: 'Data and BI roles inside finance teams',
    fields: { ...base, keywords: 'financial data analyst', keywordVariants: ['financial data analyst', 'finance data analyst', 'financial reporting analyst', 'finance bi analyst'] }
  }
];
