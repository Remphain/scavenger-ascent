import type { SourceDoc } from '../types/investigation.ts';

export type TargetSpaceKey = 'school' | 'university' | 'investigation' | 'self_improvement';

export interface AllocationResult {
  targetSpace: TargetSpaceKey;
  spaceLabel: string;
  subCategory: string;
  confidence: number;
  summary: string;
}

export function classifyAndAllocateDocument(doc: {
  title: string;
  text?: string;
  provider?: string;
  category?: string;
}): AllocationResult {
  const content = `${doc.title} ${doc.text || ''} ${doc.provider || ''}`.toLowerCase();

  // 1. Check for Self-Improvement / Machine Learning / AI / Architecture
  if (
    /\b(machine learning|neural network|algorithm|self-improvement|model architecture|optimization|training data|transformer|latency|quantization|weight)\b/.test(
      content
    )
  ) {
    return {
      targetSpace: 'self_improvement',
      spaceLabel: 'Self-Improvement & AI Memory',
      subCategory: 'Machine Learning & Engine Upgrades',
      confidence: 0.92,
      summary: 'Allocated to autonomous self-improvement memory for system learning and architectural tuning.',
    };
  }

  // 2. Check for School (Grades 1-12)
  const gradeMatch = content.match(/\bgrade\s*([0-9]{1,2})\b/);
  if (
    gradeMatch ||
    /\b(primary school|high school|homework|lesson plan|syllabus|grade 1|grade 2|grade 3|grade 4|grade 5|grade 6|grade 7|grade 8|grade 9|grade 10|grade 11|grade 12|foundation phase|intermediate phase)\b/.test(
      content
    )
  ) {
    const gradeNum = gradeMatch ? Number(gradeMatch[1]) : 7;
    const phase =
      gradeNum <= 3
        ? 'Foundation Phase (Gr 1–3)'
        : gradeNum <= 6
        ? 'Intermediate Phase (Gr 4–6)'
        : gradeNum <= 9
        ? 'Senior Phase (Gr 7–9)'
        : 'FET Phase (Gr 10–12)';
    return {
      targetSpace: 'school',
      spaceLabel: `School Curricula (${phase})`,
      subCategory: `Grade ${Math.min(12, Math.max(1, gradeNum))} Subject Library`,
      confidence: 0.88,
      summary: `Allocated to School curriculum and lesson plan library for Grade ${gradeNum}.`,
    };
  }

  // 3. Check for University / College
  if (
    /\b(university|college|faculty|semester|thesis|bachelor|master|phd|lecture|campus|curriculum|dean|professor|undergraduate|postgraduate)\b/.test(
      content
    ) ||
    /\b(law|medicine|engineering|computer science|economics|accounting|sociology|physics|chemistry|biology|business)\b/.test(
      content
    )
  ) {
    let faculty = 'General Faculty';
    if (/\b(law|legal|court|contract)\b/.test(content)) faculty = 'Law Faculty';
    else if (/\b(engineering|code|software|computer|system)\b/.test(content)) faculty = 'Engineering Faculty';
    else if (/\b(business|economics|market|finance|trade|retail)\b/.test(content)) faculty = 'Commerce & Business';
    else if (/\b(medicine|health|biology|clinical)\b/.test(content)) faculty = 'Health Sciences';

    return {
      targetSpace: 'university',
      spaceLabel: 'University & College Faculty',
      subCategory: faculty,
      confidence: 0.85,
      summary: `Allocated to University & College curriculum and higher-education research repository (${faculty}).`,
    };
  }

  // 4. Default to Investigation Archive / Dossier
  return {
    targetSpace: 'investigation',
    spaceLabel: 'Investigation Archive & Wires',
    subCategory: 'Active Dossier & Public Records',
    confidence: 0.75,
    summary: 'Allocated to investigative dossiers, source vaults, and chronology Squeeze Through analysis.',
  };
}
