import type {
  PiiCategory,
  PiiRedactionEntry,
  SanitizationOptions,
  SanitizationResult,
} from "../types/decision.ts";

interface PatternRule {
  category: PiiCategory;
  tag: string;
  regex: RegExp;
  requiresOption?: keyof SanitizationOptions;
}

const BASE_RULES: PatternRule[] = [
  {
    category: "api_key",
    tag: "API_KEY",
    regex:
      /\b(?:AIza[0-9A-Za-z_-]{20,}|sk-[A-Za-z0-9_-]{16,}|ghp_[A-Za-z0-9]{20,}|gho_[A-Za-z0-9]{20,}|xox[baprs]-[A-Za-z0-9-]{10,}|AKIA[0-9A-Z]{16})\b/g,
  },
  {
    category: "bearer_token",
    tag: "AUTH_TOKEN",
    regex: /\bBearer\s+[A-Za-z0-9\-._~+/]+=*\b/gi,
  },
  {
    category: "email",
    tag: "EMAIL",
    regex: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g,
  },
  {
    category: "ssn_or_tax_id",
    tag: "TAX_ID",
    regex: /\b\d{3}-\d{2}-\d{4}\b/g,
  },
  {
    category: "payment_card",
    tag: "CARD_NUM",
    regex: /\b(?:\d[ -]*?){13,16}\b/g,
  },
  {
    category: "phone",
    tag: "PHONE",
    regex: /(?:\+?\d{1,3}[\s.-]?)?(?:\(\d{3}\)|\d{3})[\s.-]?\d{3}[\s.-]?\d{4}\b/g,
  },
  {
    category: "financial_figure",
    tag: "FIN_AMT",
    regex: /(?:[$€£]\s?\d[\d,]*(?:\.\d{1,2})?(?:\s?(?:k|K|m|M|b|B))?|\b\d[\d,]*(?:\.\d{1,2})?\s?(?:USD|EUR|GBP)\b)/g,
    requiresOption: "redactFinancialFigures",
  },
];

function maskValue(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.length <= 4) {
    return "***";
  }
  if (trimmed.includes("@")) {
    const [local, domain] = trimmed.split("@");
    const safeLocal = local.length > 1 ? `${local[0]}***` : "***";
    return `${safeLocal}@${domain ?? "***"}`;
  }
  const start = trimmed.slice(0, 3);
  const end = trimmed.slice(-2);
  return `${start}***${end}`;
}

export function sanitizeTextLocally(
  input: string,
  options: SanitizationOptions = { redactFinancialFigures: false }
): SanitizationResult {
  if (!input) {
    return {
      sanitizedText: "",
      redactions: [],
      totalRedacted: 0,
      originalLength: 0,
      sanitizedLength: 0,
    };
  }

  let workingText = input;
  const entries: PiiRedactionEntry[] = [];
  const categoryCounters: Record<string, number> = {};

  for (const rule of BASE_RULES) {
    if (rule.requiresOption && !options[rule.requiresOption]) {
      continue;
    }

    const pattern = new RegExp(rule.regex.source, rule.regex.flags);
    workingText = workingText.replace(pattern, (match) => {
      // Avoid double-redacting already inserted placeholders
      if (match.startsWith("[REDACTED_")) {
        return match;
      }

      // Guard payment card rule from matching ordinary short timestamps/years
      if (rule.category === "payment_card") {
        const digitsOnly = match.replace(/\D/g, "");
        if (digitsOnly.length < 13 || digitsOnly.length > 16) {
          return match;
        }
      }

      const nextCount = (categoryCounters[rule.category] ?? 0) + 1;
      categoryCounters[rule.category] = nextCount;
      const placeholder = `[REDACTED_${rule.tag}_${nextCount}]`;

      entries.push({
        id: `${rule.category}-${nextCount}`,
        category: rule.category,
        placeholder,
        count: 1,
        maskedPreview: maskValue(match),
      });

      return placeholder;
    });
  }

  return {
    sanitizedText: workingText,
    redactions: entries,
    totalRedacted: entries.length,
    originalLength: input.length,
    sanitizedLength: workingText.length,
  };
}

export interface SanitizedBatchPayload {
  sanitizedScenario: string;
  sanitizedHypothesis: string;
  sanitizedParentSummary: string;
  sanitizedNonNegotiables: string[];
  redactions: PiiRedactionEntry[];
  totalRedacted: number;
}

export function sanitizeDecisionInputs(
  params: {
    scenario: string;
    hypothesis: string;
    parentSummary: string;
    nonNegotiables: string[];
  },
  options: SanitizationOptions
): SanitizedBatchPayload {
  const scenarioRes = sanitizeTextLocally(params.scenario, options);
  const hypothesisRes = sanitizeTextLocally(params.hypothesis, options);
  const parentRes = sanitizeTextLocally(params.parentSummary, options);

  const nonNegResults = params.nonNegotiables.map((item) =>
    sanitizeTextLocally(item, options)
  );

  const combinedRedactions: PiiRedactionEntry[] = [
    ...scenarioRes.redactions.map((r) => ({ ...r, id: `scenario-${r.id}` })),
    ...hypothesisRes.redactions.map((r) => ({ ...r, id: `hypothesis-${r.id}` })),
    ...parentRes.redactions.map((r) => ({ ...r, id: `parent-${r.id}` })),
    ...nonNegResults.flatMap((res, idx) =>
      res.redactions.map((r) => ({ ...r, id: `nonneg-${idx}-${r.id}` }))
    ),
  ];

  return {
    sanitizedScenario: scenarioRes.sanitizedText,
    sanitizedHypothesis: hypothesisRes.sanitizedText,
    sanitizedParentSummary: parentRes.sanitizedText,
    sanitizedNonNegotiables: nonNegResults.map((r) => r.sanitizedText),
    redactions: combinedRedactions,
    totalRedacted: combinedRedactions.length,
  };
}
