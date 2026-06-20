# Candidate Data Integrity Rules

## Source of Truth
- The resume text is the primary source for candidate facts.
- Do not override resume facts with inference unless explicitly marked as "inferred" or "needs_review".

## Allowed Inferences
- "Years of experience" may be calculated from employment dates if dates are present.
- "Work preference" may be inferred from job description context (remote/hybrid) if the candidate does not state it.
- "Top skills" may be reordered based on job relevance, but the skill list itself must come from the resume.

## Forbidden Inferences
- Never invent employers, job titles, dates, education, certifications, or skills.
- Never invent contact information, links, or location details.
- Never invent salary expectations or work authorization.
- Never invent project names or achievements.

## Missing Fields
- If a field is not present in the resume and cannot be safely inferred, set `status: "missing"` and `confidence: 0.0`.
- If a field is partially present but ambiguous, set `status: "needs_review"` and a low confidence score.
- Only set `status: "source_confirmed"` when the value is explicitly stated in the resume.
- Only set `status: "externally_verified"` if the system actually queried an external source (e.g., LinkedIn API, certification database) and received a verified match.

## Data Quality
- Normalize dates to ISO format (YYYY-MM) when possible.
- Normalize job titles to common industry forms (e.g., "Sr SWE" → "Senior Software Engineer").
- Normalize skills to canonical names (e.g., "React.js" → "React").
- Normalize links to full URLs (e.g., "linkedin.com/in/username" → "https://linkedin.com/in/username").
