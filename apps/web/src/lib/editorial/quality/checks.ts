import type { ArticleDraftInput, QualityCheckResult } from '@vartha/shared';
import {
  countWords,
  countKannadaCharacters,
  countLatinCharacters,
  hasKannadaNumerals,
  extractKannadaNumerals,
  splitParagraphs,
  splitSentences,
  isAllUpperLatin,
  hasRepeatedPunctuation,
  hasExcessiveWhitespace,
  extractSignificantKeywords,
} from './normalizer';

const PLACEHOLDER_PATTERNS = [
  /lorem\s+ipsum/i,
  /dolor\s+sit\s+amet/i,
  /\bTODO\s*[:\-–—]/i,
  /\b\[\s*TODO\b/i,
  /\bTODO\s+(insert|add|update|verify|check|write|pending|here)\b/i,
  /\bTODO\b/, // Explicit uppercase editorial TODO marker
  /\btest\s+draft\b/i,
  /\bdummy\s+(text|content|paragraph|article|copy|data)\b/i,
  /\bplaceholder\s+(text|content|paragraph)\b/i,
  /\bxxx+\b/i,
  /ಶೀರ್ಷಿಕೆ\s+ಇಲ್ಲಿದೆ/u,
  /ವಿವರ\s+ಇಲ್ಲಿದೆ/u,
  /ಇಲ್ಲಿ\s+ಬರೆಯಿರಿ/u,
  /ಪಠ್ಯ\s+ಹಾಕಿ/u,
];

/**
 * Executes deterministic quality checks against an article draft.
 * Never throws; returns an array of QualityCheckResult warnings.
 */
export function runQualityChecks(draft: ArticleDraftInput): QualityCheckResult[] {
  const warnings: QualityCheckResult[] = [];

  const title = draft.title ? draft.title.trim() : '';
  const body = draft.content_plain ? draft.content_plain.trim() : '';
  const excerpt = draft.excerpt ? draft.excerpt.trim() : '';
  const categoryId = draft.category_id ? draft.category_id.trim() : '';
  const slug = draft.slug ? draft.slug.trim() : '';
  const locale = (draft.locale || 'kn').toLowerCase();

  // =========================================================================
  // A. HEADLINE QUALITY CHECKS
  // =========================================================================

  if (!title) {
    warnings.push({
      checkId: 'headline_empty',
      severity: 'high',
      category: 'headline',
      message: 'ಮುಖ್ಯಾಂಶ ಖಾಲಿಯಾಗಿದೆ (ಶೀರ್ಷಿಕೆ ಅಗತ್ಯ)',
      messageEn: 'Headline is missing or empty.',
      field: 'title',
      evidence: 'ಶೀರ್ಷಿಕೆ ನಮೂದಿಸಿಲ್ಲ',
      scoreImpact: 30,
    });
  } else {
    // Headline short
    const titleWords = countWords(title);
    if (title.length < 10 || titleWords < 3) {
      warnings.push({
        checkId: 'headline_too_short',
        severity: 'warning',
        category: 'headline',
        message: 'ಮುಖ್ಯಾಂಶ ತೀರಾ ಚಿಕ್ಕದಾಗಿದೆ (ಕನಿಷ್ಠ 10 ಅಕ್ಷರ ಅಥವಾ 3 ಪದಗಳು ಶಿಫಾರಸು)',
        messageEn: 'Headline is too short (minimum 10 characters or 3 words recommended).',
        field: 'title',
        evidence: `ಪ್ರಸ್ತುತ ಉದ್ದ: ${title.length} ಅಕ್ಷರಗಳು, ${titleWords} ಪದಗಳು`,
        scoreImpact: 10,
      });
    }

    // Headline long
    if (title.length > 120) {
      warnings.push({
        checkId: 'headline_too_long',
        severity: 'warning',
        category: 'headline',
        message: 'ಮುಖ್ಯಾಂಶ ತೀರಾ ದೀರ್ಘವಾಗಿದೆ (ಗರಿಷ್ಠ 120 ಅಕ್ಷರಗಳು ಶಿಫಾರಸು)',
        messageEn: 'Headline is too long (maximum 120 characters recommended).',
        field: 'title',
        evidence: `ಪ್ರಸ್ತುತ ಉದ್ದ: ${title.length} ಅಕ್ಷರಗಳು (ಶಿಫಾರಸು: <= 120)`,
        scoreImpact: 10,
      });
    }

    // Headline repeated punctuation
    if (hasRepeatedPunctuation(title, 2)) {
      warnings.push({
        checkId: 'headline_excessive_punctuation',
        severity: 'warning',
        category: 'headline',
        message: 'ಮುಖ್ಯಾಂಶದಲ್ಲಿ ಅನಗತ್ಯ ವಿರಾಮಚಿಹ್ನೆಗಳ ಪುನರಾವರ್ತನೆ ಕಂಡುಬಂದಿದೆ (??, !!, ..)',
        messageEn: 'Headline contains repeated punctuation marks.',
        field: 'title',
        evidence: 'ಪುನರಾವರ್ತಿತ ವಿರಾಮಚಿಹ್ನೆಗಳು ಪತ್ತೆಯಾಗಿವೆ',
        scoreImpact: 10,
      });
    }

    // Headline ALL-CAPS Latin
    if (isAllUpperLatin(title)) {
      warnings.push({
        checkId: 'headline_all_caps',
        severity: 'warning',
        category: 'headline',
        message: 'ಇಂಗ್ಲಿಷ್ ಮುಖ್ಯಾಂಶವನ್ನು ಸಂಪೂರ್ಣ ದೊಡ್ಡಕ್ಷರಗಳಲ್ಲಿ (ALL-CAPS) ಬರೆಯಲಾಗಿದೆ',
        messageEn: 'Headline is written entirely in uppercase Latin characters.',
        field: 'title',
        evidence: title.slice(0, 40) + '...',
        scoreImpact: 10,
      });
    }

    // Headline excessive whitespace
    if (hasExcessiveWhitespace(draft.title || '')) {
      warnings.push({
        checkId: 'headline_excessive_whitespace',
        severity: 'info',
        category: 'headline',
        message: 'ಮುಖ್ಯಾಂಶದಲ್ಲಿ ಹೆಚ್ಚುವರಿ ಖಾಲಿ ಜಾಗಗಳು (spaces) ಕಂಡುಬಂದಿವೆ',
        messageEn: 'Headline contains leading, trailing, or multiple consecutive spaces.',
        field: 'title',
        evidence: 'ಹೆಚ್ಚುವರಿ ಖಾಲಿ ಜಾಗ ಪತ್ತೆಯಾಗಿದೆ',
        scoreImpact: 5,
      });
    }

    // Headline / Body mismatch
    if (body) {
      const titleKeywords = extractSignificantKeywords(title);
      if (titleKeywords.length >= 3) {
        const bodyLower = body.toLowerCase();
        const matchingKeywords = titleKeywords.filter((kw) => bodyLower.includes(kw));
        if (matchingKeywords.length === 0) {
          warnings.push({
            checkId: 'headline_body_mismatch',
            severity: 'warning',
            category: 'headline',
            message: 'ಮುಖ್ಯಾಂಶ ಮತ್ತು ವಿವರದಲ್ಲಿ ವ್ಯತ್ಯಾಸದ ಸಾಧ್ಯತೆ (ಪರಿಶೀಲನೆ ಶಿಫಾರಸು)',
            messageEn: 'Possible headline/body topic mismatch (editorial review suggested).',
            field: 'title',
            evidence: `ಮುಖ್ಯಾಂಶದ ಕೀವರ್ಡ್‌ಗಳು ಲೇಖನದಲ್ಲಿಲ್ಲ: ${titleKeywords.slice(0, 3).join(', ')}`,
            scoreImpact: 15,
          });
        }
      }
    }
  }

  // =========================================================================
  // B. BODY QUALITY CHECKS
  // =========================================================================

  if (!body) {
    warnings.push({
      checkId: 'body_empty',
      severity: 'high',
      category: 'body',
      message: 'ಲೇಖನದ ವಿವರ ಪಠ್ಯ ಖಾಲಿಯಾಗಿದೆ (Body text is empty)',
      messageEn: 'Article body text is empty.',
      field: 'content',
      evidence: 'ಯಾವುದೇ ಪಠ್ಯವಿಲ್ಲ',
      scoreImpact: 40,
    });
  } else {
    const bodyWords = countWords(body);

    // Extremely short body
    if (bodyWords < 50 || body.length < 100) {
      warnings.push({
        checkId: 'body_too_short',
        severity: 'warning',
        category: 'body',
        message: 'ಲೇಖನದ ವಿವರ ತೀರಾ ಸಂಕ್ಷಿಪ್ತವಾಗಿದೆ (ಕನಿಷ್ಠ 50 ಪದಗಳು ಶಿಫಾರಸು)',
        messageEn: 'Article body is very short (minimum 50 words recommended).',
        field: 'content',
        evidence: `ಪ್ರಸ್ತುತ: ${bodyWords} ಪದಗಳು, ${body.length} ಅಕ್ಷರಗಳು`,
        scoreImpact: 15,
      });
    }

    // Excessive repeated whitespace
    if (/\n{3,}|\s{4,}/.test(draft.content_plain || '')) {
      warnings.push({
        checkId: 'body_excessive_whitespace',
        severity: 'info',
        category: 'body',
        message: 'ಲೇಖನದಲ್ಲಿ ಸತತ ಹಲವು ಖಾಲಿ ಸಾಲುಗಳು ಅಥವಾ ಜಾಗಗಳು ಕಂಡುಬಂದಿವೆ',
        messageEn: 'Article contains large blocks of multiple consecutive blank lines or spaces.',
        field: 'content',
        evidence: 'ಹೆಚ್ಚುವರಿ ಸಾಲುಗಳು / ಖಾಲಿ ಜಾಗಗಳು ಪತ್ತೆಯಾಗಿವೆ',
        scoreImpact: 5,
      });
    }

    // Excessive repeated punctuation
    if (hasRepeatedPunctuation(body, 3)) {
      warnings.push({
        checkId: 'body_excessive_punctuation',
        severity: 'warning',
        category: 'body',
        message: 'ಲೇಖನದ ಪಠ್ಯದಲ್ಲಿ ಸತತ ವಿರಾಮಚಿಹ್ನೆಗಳು ಪುನರಾವರ್ತನೆಯಾಗಿವೆ (e.g. ???, !!!, ....)',
        messageEn: 'Article body contains runs of repeated punctuation.',
        field: 'content',
        evidence: 'ಸತತ 3 ಅಥವಾ ಹೆಚ್ಚು ವಿರಾಮಚಿಹ್ನೆಗಳು ಪತ್ತೆಯಾಗಿವೆ',
        scoreImpact: 5,
      });
    }

    // Repeated sentences
    const sentences = splitSentences(body);
    if (sentences.length >= 4) {
      const sentenceCounts = new Map<string, number>();
      for (const s of sentences) {
        if (s.length >= 20) {
          const norm = s.toLowerCase().replace(/\s+/g, ' ');
          sentenceCounts.set(norm, (sentenceCounts.get(norm) || 0) + 1);
        }
      }
      let duplicateSentenceCount = 0;
      let sampleDuplicate = '';
      for (const [sNorm, count] of sentenceCounts.entries()) {
        if (count >= 2) {
          duplicateSentenceCount++;
          if (!sampleDuplicate) sampleDuplicate = sNorm;
        }
      }
      if (duplicateSentenceCount > 0) {
        warnings.push({
          checkId: 'body_repeated_sentences',
          severity: 'warning',
          category: 'body',
          message: `ಲೇಖನದಲ್ಲಿ ಒಂದೇ ವಾಕ್ಯ ${duplicateSentenceCount} ಬಾರಿ ಪುನರಾವರ್ತನೆಯಾಗಿದೆ`,
          messageEn: 'Suspiciously repeated sentences detected in article body.',
          field: 'content',
          evidence: `ಪುನರಾವರ್ತಿತ: "${sampleDuplicate.slice(0, 50)}..."`,
          scoreImpact: 15,
        });
      }
    }

    // Repeated paragraphs
    const paragraphs = splitParagraphs(body);
    if (paragraphs.length >= 2) {
      const paraCounts = new Map<string, number>();
      for (const p of paragraphs) {
        if (p.length >= 30) {
          const norm = p.toLowerCase().replace(/\s+/g, ' ');
          paraCounts.set(norm, (paraCounts.get(norm) || 0) + 1);
        }
      }
      let duplicateParaCount = 0;
      for (const [, count] of paraCounts.entries()) {
        if (count >= 2) duplicateParaCount++;
      }
      if (duplicateParaCount > 0) {
        warnings.push({
          checkId: 'body_repeated_paragraphs',
          severity: 'high',
          category: 'body',
          message: `ಲೇಖನದಲ್ಲಿ ${duplicateParaCount} ಪ್ಯಾರಾಗ್ರಾಫ್‌ಗಳು ಸಂಪೂರ್ಣ ಪುನರಾವರ್ತನೆಯಾಗಿವೆ`,
          messageEn: 'Identical duplicate paragraphs detected in article body.',
          field: 'content',
          evidence: `${duplicateParaCount} ಪುನರಾವರ್ತಿತ ಪ್ಯಾರಾಗ್ರಾಫ್‌ಗಳು ಕಂಡುಬಂದಿವೆ`,
          scoreImpact: 20,
        });
      }
    }

    // Excessive paragraph length (> 1500 chars in a single paragraph)
    const longParas = paragraphs.filter((p) => p.length > 1500);
    if (longParas.length > 0) {
      warnings.push({
        checkId: 'body_excessive_paragraph_length',
        severity: 'info',
        category: 'body',
        message: 'ತೀರಾ ಉದ್ದವಾದ ಪ್ಯಾರಾಗ್ರಾಫ್ ಕಂಡುಬಂದಿದೆ (ಓದುಗರ ಅನುಕೂಲಕ್ಕಾಗಿ ವಿಭಾಗಿಸಲು ಶಿಫಾರಸು)',
        messageEn: 'Single paragraph exceeds 1500 characters without breaks.',
        field: 'content',
        evidence: `ದೀರ್ಘ ಪ್ಯಾರಾಗ್ರಾಫ್ ಉದ್ದ: ${longParas[0].length} ಅಕ್ಷರಗಳು`,
        scoreImpact: 5,
      });
    }

    // Placeholder text detection
    for (const pattern of PLACEHOLDER_PATTERNS) {
      if (pattern.test(body) || pattern.test(title)) {
        warnings.push({
          checkId: 'body_placeholder_text',
          severity: 'high',
          category: 'body',
          message: 'ಲೇಖನದಲ್ಲಿ ಕರಡು ಅಥವಾ ಪ್ಲೇಸ್‌ಹೋಲ್ಡರ್ ಪಠ್ಯ ಕಂಡುಬಂದಿದೆ (Placeholder text detected)',
          messageEn: 'Draft or placeholder text found in article.',
          field: 'content',
          evidence: 'ಪ್ಲೇಸ್‌ಹೋಲ್ಡರ್ ಪತ್ತೆಯಾಗಿದೆ',
          scoreImpact: 25,
        });
        break;
      }
    }
  }

  // =========================================================================
  // C. STRUCTURE CHECKS
  // =========================================================================

  if (!title) {
    warnings.push({
      checkId: 'structure_missing_headline',
      severity: 'high',
      category: 'structure',
      message: 'ಲೇಖನ ರಚನೆ: ಶೀರ್ಷಿಕೆ ಲಭ್ಯವಿಲ್ಲ',
      messageEn: 'Article structure: missing required headline.',
      field: 'title',
      evidence: 'ಶೀರ್ಷಿಕೆ ಕ್ಷೇತ್ರ ಖಾಲಿ ಇದೆ',
      scoreImpact: 25,
    });
  }

  if (!body) {
    warnings.push({
      checkId: 'structure_missing_body',
      severity: 'high',
      category: 'structure',
      message: 'ಲೇಖನ ರಚನೆ: ವಿವರ ಪಠ್ಯ ಲಭ್ಯವಿಲ್ಲ',
      messageEn: 'Article structure: missing required content.',
      field: 'content',
      evidence: 'ವಿವರ ಪಠ್ಯ ಕ್ಷೇತ್ರ ಖಾಲಿ ಇದೆ',
      scoreImpact: 25,
    });
  }

  if (!categoryId) {
    warnings.push({
      checkId: 'structure_missing_category',
      severity: 'high',
      category: 'structure',
      message: 'ಲೇಖನ ರಚನೆ: ವರ್ಗ (Category) ಆಯ್ಕೆಮಾಡಿಲ್ಲ',
      messageEn: 'Article structure: category is not selected.',
      field: 'category_id',
      evidence: 'ವರ್ಗ ಆಯ್ಕೆಯಾಗಿಲ್ಲ',
      scoreImpact: 15,
    });
  }

  if (!slug) {
    warnings.push({
      checkId: 'structure_missing_slug',
      severity: 'warning',
      category: 'structure',
      message: 'ಲೇಖನ ರಚನೆ: ಯುಆರ್‌ಎಲ್ ಸ್ಲಗ್ (Slug) ನಮೂದಿಸಿಲ್ಲ',
      messageEn: 'Article structure: URL slug is missing.',
      field: 'slug',
      evidence: 'ಸ್ಲಗ್ ಖಾಲಿ ಇದೆ',
      scoreImpact: 10,
    });
  }

  if (body.length > 500 && splitParagraphs(body).length <= 1) {
    warnings.push({
      checkId: 'structure_no_paragraphs',
      severity: 'info',
      category: 'structure',
      message: 'ಲೇಖನದಲ್ಲಿ ಪ್ಯಾರಾಗ್ರಾಫ್ ವಿಭಾಗವಿಲ್ಲ (ಒಂದೇ ನಿರಂತರ ಬ್ಲಾಕ್ ಆಗಿದೆ)',
      messageEn: 'Article body exceeds 500 characters with no paragraph breaks.',
      field: 'content',
      evidence: 'ಪ್ಯಾರಾಗ್ರಾಫ್ ವಿಭಾಗ ಅಗತ್ಯ',
      scoreImpact: 5,
    });
  }

  if (slug && /^(untitled|test|draft|dummy|temp)/i.test(slug)) {
    warnings.push({
      checkId: 'structure_suspicious_placeholder',
      severity: 'warning',
      category: 'structure',
      message: 'ಸ್ಲಗ್‌ನಲ್ಲಿ ಪ್ಲೇಸ್‌ಹೋಲ್ಡರ್ ಪದವಿದೆ (untitled/test/draft)',
      messageEn: 'URL slug contains placeholder term.',
      field: 'slug',
      evidence: `ಸ್ಲಗ್: "${slug}"`,
      scoreImpact: 10,
    });
  }

  // =========================================================================
  // D. LANGUAGE CONSISTENCY CHECKS
  // =========================================================================

  if (body) {
    const kannadaChars = countKannadaCharacters(body) + countKannadaCharacters(title);
    const latinChars = countLatinCharacters(body) + countLatinCharacters(title);
    const totalWords = countWords(body) + countWords(title);

    // Kannada expected (locale == 'kn'), but content has > 30 words and 0 Kannada characters
    if (locale === 'kn' && totalWords > 30 && kannadaChars === 0 && latinChars > 50) {
      warnings.push({
        checkId: 'language_kannada_expected_english_only',
        severity: 'warning',
        category: 'language',
        message: 'ಕನ್ನಡ ಲೇಖನದಲ್ಲಿ ಕೇವಲ ಇಂಗ್ಲಿಷ್ ಪಠ್ಯ ಕಂಡುಬಂದಿದೆ (ಕನ್ನಡ ಅಕ್ಷರಗಳಿಲ್ಲ)',
        messageEn: 'Article locale is Kannada, but content is entirely in English.',
        field: 'content',
        evidence: `ಕನ್ನಡ ಅಕ್ಷರಗಳು: 0, ಇಂಗ್ಲಿಷ್ ಅಕ್ಷರಗಳು: ${latinChars}`,
        scoreImpact: 15,
      });
    }

    // English expected (locale == 'en'), but content has > 20 words and 0 Latin characters
    if (locale === 'en' && totalWords > 20 && latinChars === 0 && kannadaChars > 40) {
      warnings.push({
        checkId: 'language_english_expected_kannada_only',
        severity: 'warning',
        category: 'language',
        message: 'ಇಂಗ್ಲಿಷ್ ಲೇಖನದಲ್ಲಿ ಕೇವಲ ಕನ್ನಡ ಪಠ್ಯ ಕಂಡುಬಂದಿದೆ (ಇಂಗ್ಲಿಷ್ ಅಕ್ಷರಗಳಿಲ್ಲ)',
        messageEn: 'Article locale is English, but content is entirely in Kannada.',
        field: 'content',
        evidence: `ಇಂಗ್ಲಿಷ್ ಅಕ್ಷರಗಳು: 0, ಕನ್ನಡ ಅಕ್ಷರಗಳು: ${kannadaChars}`,
        scoreImpact: 15,
      });
    }
  }

  // =========================================================================
  // E. NUMERAL & FORMATTING CONSISTENCY CHECKS
  // =========================================================================

  const titleKannadaDigits = extractKannadaNumerals(title);
  const bodyKannadaDigits = extractKannadaNumerals(body);
  const totalKannadaDigits = Array.from(new Set([...titleKannadaDigits, ...bodyKannadaDigits]));

  if (totalKannadaDigits.length > 0) {
    warnings.push({
      checkId: 'formatting_kannada_numerals_detected',
      severity: 'warning',
      category: 'formatting',
      message: 'ಲೇಖನದಲ್ಲಿ ಕನ್ನಡ ಅಂಕಿಗಳು ಕಂಡುಬಂದಿವೆ (ಪಾಶ್ಚಾತ್ಯ ಅಂಕಿಗಳನ್ನು 0-9 ಬಳಸಿ)',
      messageEn: 'Kannada numerals [೦-೯] detected in content. Western numerals (0-9) are recommended.',
      field: 'content',
      evidence: `ಕಂಡುಬಂದ ಕನ್ನಡ ಅಂಕಿಗಳು: ${totalKannadaDigits.join(', ')}`,
      scoreImpact: 5,
    });
  }

  return warnings;
}
