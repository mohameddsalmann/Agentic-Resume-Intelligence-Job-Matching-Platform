# Candidate Data Integrity Rules

## Source of Truth
- Verified facts come strictly from three sources: (1) parsed source CV text, (2) user-edited Master Profile fields, and (3) user answers during the clarification Q&A.
- Job description text is NEVER a source of candidate facts (do NOT infer candidate skills, seniority, location, or work preference from the JD).

## Allowed Transformations
- Rephrasing verified bullets for clarity and conciseness.
- Reordering existing skills and verified bullets by relevance to the target job description.
- Normalizing dates (e.g., "YYYY-MM") and preserving canonical technology casing (e.g., "iOS", "gRPC", "FastAPI", "PostgreSQL", "Next.js").
- Computing years of experience strictly from explicit employment date ranges when present.

## Forbidden Inferences & Fabrications
- Never invent or alter employers, job titles, dates, education, GPA, certifications, links, or skills.
- Never invent numbers, percentages, currencies, user counts, latency, uptime, or team sizes.
- Never copy requirements or work preference from the job description into the candidate profile.
- Never infer protected traits (age, gender, race, religion, nationality, marital status, disability) or citizenship/work authorization.

## Provenance Requirement
- Every extracted profile item must retain its source span (page/line anchor or exact quote).
- Every rewritten bullet must link to the exact original bullet text (and any user clarification answer ID used).
- If a metric or skill cannot be verified against the source pool, flag it and revert rather than guess.
