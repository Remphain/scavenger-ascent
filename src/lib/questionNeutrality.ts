export function checkQuestionNeutrality(q: string): { neutral: boolean; hint: string } {
  const trimmed = q.trim();
  if (!trimmed) {
    return {
      neutral: false,
      hint: 'Start by framing what happened, who participated, and what documents would prove or disprove it.',
    };
  }
  if (trimmed.length < 12) {
    return {
      neutral: false,
      hint: 'Add a bit more specificity (actors, mechanism, or policy/event) so automated ingestion stays focused.',
    };
  }
  if (
    /\b(corruptly|conspired|rigged|secretly plotted|cover-up|evil|guilty|obviously|crooked|scam)\b/i.test(
      trimmed
    )
  ) {
    return {
      neutral: false,
      hint: 'Coaching gate: Your question contains conclusion-loaded words. Rephrase toward observable mechanisms ("What documented financial or procedural links...") before advancing.',
    };
  }
  return {
    neutral: true,
    hint: 'Strong neutral framing: focuses on verifiable mechanisms rather than pre-judging intent.',
  };
}
