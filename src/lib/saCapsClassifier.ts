import {
  SA_CAPS_GRADES,
  SA_CAPS_SUBJECT_TEMPLATES,
  getCapsGradeMeta,
  getCapsSubjectsForGrade,
  type SaCapsGradeKey,
} from '../data/saCapsCatalog.ts';
import { getCapsTermSyllabusPreview } from '../data/saCapsAtpContent.ts';
import {
  SA_11_MULTILINGUAL_PACK_LIST,
  getMultilingualPack,
  type SaTeachingLanguageId,
} from '../data/saCapsMultilingual.ts';

export interface CapsResourceClassification {
  detectedLanguageId: SaTeachingLanguageId | 'unknown';
  detectedLanguageLabel: string;
  languageConfidence: 'high' | 'moderate' | 'uncertain';
  languageMatchedMarkers: string[];
  detectedGrade: SaCapsGradeKey | null;
  detectedGradeLabel: string;
  detectedSubjectId: string | null;
  detectedSubjectTitle: string;
  matchedTopics: Array<{
    term: 1 | 2 | 3 | 4;
    weekInTerm: number;
    topic: string;
    overlapScore: number;
  }>;
  uncertaintyNotes: string[];
}

function normalizeForMatch(s: string): string {
  return String(s || '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s'-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function classifyResourceForCaps(input: {
  title: string;
  text?: string;
  fallbackGrade?: SaCapsGradeKey;
}): CapsResourceClassification {
  const combinedRaw = `${input.title || ''}\n${(input.text || '').slice(0, 4000)}`;
  const combinedLower = combinedRaw.toLowerCase();
  const normalized = normalizeForMatch(combinedRaw);
  const words = new Set(normalized.split(/\s+/).filter((w) => w.length >= 2));

  // 1. Detect language across all 11 official South African languages
  const langScores: Array<{
    id: SaTeachingLanguageId;
    name: string;
    score: number;
    markers: string[];
  }> = [];

  for (const pack of SA_11_MULTILINGUAL_PACK_LIST) {
    let score = 0;
    const markers: string[] = [];

    if (combinedLower.includes(pack.name.toLowerCase()) || combinedLower.includes(pack.id === 'nso' ? 'sesotho sa leboa' : pack.nativeName.toLowerCase())) {
      score += 5;
      markers.push(`label:${pack.name}`);
    }

    for (const mw of pack.detectionMarkers.strongWords) {
      const mLow = mw.toLowerCase();
      if (words.has(mLow) || (mLow.length >= 5 && combinedLower.includes(mLow))) {
        score += mLow.length >= 7 ? 3 : 2;
        if (markers.length < 6) markers.push(mw);
      }
    }

    if (pack.detectionMarkers.chars) {
      for (const ch of pack.detectionMarkers.chars) {
        if (combinedRaw.includes(ch)) {
          score += 4;
          if (markers.length < 6) markers.push(`diacritic:${ch}`);
        }
      }
    }

    if (pack.detectionMarkers.bigrams) {
      for (const bg of pack.detectionMarkers.bigrams) {
        if (combinedLower.includes(bg)) {
          score += 1.5;
          if (markers.length < 6) markers.push(`pattern:${bg}`);
        }
      }
    }

    langScores.push({ id: pack.id, name: pack.name, score, markers });
  }

  langScores.sort((a, b) => b.score - a.score);
  const bestLang = langScores[0];
  const secondLang = langScores[1];
  const uncertaintyNotes: string[] = [];

  let detectedLanguageId: SaTeachingLanguageId | 'unknown' = 'unknown';
  let detectedLanguageLabel = 'Uncertain / Mixed language';
  let languageConfidence: CapsResourceClassification['languageConfidence'] = 'uncertain';
  let languageMatchedMarkers: string[] = [];

  if (bestLang && bestLang.score >= 2) {
    detectedLanguageId = bestLang.id;
    detectedLanguageLabel = getMultilingualPack(bestLang.id).name;
    languageMatchedMarkers = bestLang.markers;
    const gap = bestLang.score - (secondLang?.score || 0);
    if (bestLang.score >= 7 && gap >= 2) {
      languageConfidence = 'high';
    } else if (bestLang.score >= 4 && gap >= 1) {
      languageConfidence = 'moderate';
    } else {
      languageConfidence = 'uncertain';
      uncertaintyNotes.push(
        `Language signal is close between ${bestLang.name} and ${secondLang?.name || 'other languages'}; please confirm manually.`
      );
    }
  } else {
    uncertaintyNotes.push(
      'Insufficient language markers in filename or excerpt to classify confidently.'
    );
  }

  // 2. Detect CAPS Grade (Grade R – Grade 12) across all 11 official languages
  const gradeKeywords = 'grade|gr\\.?|graad|ibanga|libanga|ligala|mphato|mophato|kereiti|gireidi|giredi|ntanga';
  let detectedGrade: SaCapsGradeKey | null = null;
  if (new RegExp(`(?:^|[^a-z0-9])(?:${gradeKeywords})[\\s_-]*r(?:$|[^a-z0-9])`, 'i').test(combinedRaw)) {
    detectedGrade = 'grade_r';
  } else {
    const grMatch = combinedRaw.match(new RegExp(`(?:^|[^a-z0-9])(?:${gradeKeywords}|g)[\\s_-]*(1[0-2]|[1-9])(?:$|[^a-z0-9])`, 'i'));
    if (grMatch) {
      const n = Number(grMatch[1]);
      const matchMeta = SA_CAPS_GRADES.find((g) => g.gradeNumber === n);
      if (matchMeta) detectedGrade = matchMeta.key;
    } else if (/(?:^|[^a-z0-9])(matric|matriek|nsc)(?:$|[^a-z0-9])/i.test(combinedRaw)) {
      detectedGrade = 'grade_12';
      uncertaintyNotes.push('Matched "Matric/Matriek/NSC" as Grade 12; verify if resource spans Grades 10–12.');
    }
  }

  const effectiveGradeForLookup = detectedGrade || input.fallbackGrade || 'grade_10';
  const gradeLabel = detectedGrade
    ? getCapsGradeMeta(detectedGrade).label
    : `Unverified (checking against ${getCapsGradeMeta(effectiveGradeForLookup).label})`;

  // 3. Detect Subject using CAPS templates + multilingual keywords
  const candidateSubjects = getCapsSubjectsForGrade(effectiveGradeForLookup);
  const subjectAliases: Record<string, string[]> = {
    maths: ['mathematics', 'maths', 'wiskunde', 'algebra', 'geometry', 'calculus', 'trigonometry', 'fractions', 'equation'],
    phys: ['physical sciences', 'physics', 'chemistry', 'fisiese wetenskappe', 'newton', 'stoichiometry', 'organic'],
    life_sci: ['life sciences', 'biology', 'lewenswetenskappe', 'dna', 'mitosis', 'photosynthesis', 'ecosystem'],
    acc: ['accounting', 'rekeningkunde', 'balance sheet', 'ledger', 'journal'],
    econ: ['economics', 'ekonomie', 'inflation', 'gdp', 'supply', 'demand'],
    bus: ['business studies', 'besigheidstudies'],
    hist: ['history', 'geskiedenis', 'apartheid', 'cold war', 'source analysis'],
    geog: ['geography', 'geografie', 'climatology', 'mapwork', 'geomorphology'],
    hl: ['home language', 'huistaal', 'hl'],
    fal: ['first additional', 'eerste addisionele', 'fal'],
    sal: ['second additional', 'tweede addisionele', 'sal'],
    lo: ['life orientation', 'lewensoriëntering', 'career'],
    ls: ['life skills', 'lewensvaardighede'],
    ems: ['ems', 'economic and management'],
    ns: ['natural sciences', 'natuurwetenskappe'],
    tech: ['technology', 'tegnologie'],
  };

  let bestSubjId: string | null = null;
  let bestSubjTitle = 'Unclassified subject';
  let bestSubjScore = 0;

  for (const subj of candidateSubjects) {
    let score = 0;
    const sLow = subj.name.toLowerCase();
    if (combinedLower.includes(sLow)) score += 6;
    if (subj.shortName && combinedLower.includes(subj.shortName.toLowerCase())) score += 4;
    for (const st of subj.coreStrands) {
      const tokens = st.toLowerCase().split(/[\s,&/]+/).filter((t) => t.length >= 5);
      for (const tok of tokens) {
        if (combinedLower.includes(tok)) score += 1.5;
      }
    }
    for (const [key, aliases] of Object.entries(subjectAliases)) {
      if (subj.id.includes(key) || sLow.includes(key)) {
        for (const al of aliases) {
          if (combinedLower.includes(al)) score += 2.5;
        }
      }
    }
    if (subj.isLanguage && detectedLanguageId !== 'unknown') {
      const langName = getMultilingualPack(detectedLanguageId).name.toLowerCase();
      if (combinedLower.includes(langName) && (combinedLower.includes('language') || combinedLower.includes('taal') || combinedLower.includes('hl') || combinedLower.includes('fal'))) {
        score += 3;
      }
    }
    if (score > bestSubjScore) {
      bestSubjScore = score;
      bestSubjId = subj.id;
      bestSubjTitle = subj.name;
    }
  }

  if (bestSubjScore < 2) {
    // Broad fallback scan across all templates
    for (const subj of SA_CAPS_SUBJECT_TEMPLATES) {
      if (combinedLower.includes(subj.shortName.toLowerCase()) && subj.shortName.length >= 5) {
        bestSubjId = subj.id;
        bestSubjTitle = subj.name;
        bestSubjScore = 2.5;
        break;
      }
    }
  }

  if (!bestSubjId) {
    uncertaintyNotes.push('No clear CAPS subject detected; assign manually before filing under a subject.');
  }

  // 4. Match CAPS ATP Topics when subject & grade are known
  const matchedTopics: CapsResourceClassification['matchedTopics'] = [];
  if (bestSubjId) {
    const docTokens = Array.from(words).filter((w) => w.length >= 5);
    for (let t = 1 as 1 | 2 | 3 | 4; t <= 4; t = (t + 1) as 1 | 2 | 3 | 4) {
      const preview = getCapsTermSyllabusPreview(effectiveGradeForLookup, bestSubjId, t, detectedLanguageId === 'unknown' ? 'en' : detectedLanguageId);
      preview.forEach((entry, idx) => {
        const topicLow = entry.topic.toLowerCase();
        const overlapScore = docTokens.reduce((acc, tok) => (topicLow.includes(tok) ? acc + 1 : acc), 0);
        if (overlapScore >= 2) {
          matchedTopics.push({
            term: t,
            weekInTerm: idx + 1,
            topic: entry.topic,
            overlapScore,
          });
        }
      });
    }
    matchedTopics.sort((a, b) => b.overlapScore - a.overlapScore);
  }

  return {
    detectedLanguageId,
    detectedLanguageLabel,
    languageConfidence,
    languageMatchedMarkers,
    detectedGrade,
    detectedGradeLabel: gradeLabel,
    detectedSubjectId: bestSubjId,
    detectedSubjectTitle: bestSubjTitle,
    matchedTopics: matchedTopics.slice(0, 4),
    uncertaintyNotes,
  };
}
