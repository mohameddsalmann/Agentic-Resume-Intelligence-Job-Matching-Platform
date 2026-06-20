# Employer Form Mapping Rules

## Field Mapping from Resume
- Full name: `name` from structured candidate profile.
- Email: `email` from structured candidate profile.
- Phone: `phone` from structured candidate profile.
- LinkedIn: `linkedin` from structured candidate profile.
- GitHub: `github` from structured candidate profile.
- Portfolio: `portfolio` from structured candidate profile; if missing, leave blank and mark as "needs_review".
- Current location: `location` from structured candidate profile.
- Notice period: use value provided by candidate in input; if not provided, infer from resume or mark as "needs_review".
- Target role: use target role from candidate input.
- Years of experience: `experience_years` from structured candidate profile.
- Top skills: first 5 skills from `skills`, ordered by relevance to target role.
- Work preference: infer from job description "Remote/On-site/Hybrid" if stated; otherwise mark as "needs_review".
- Candidate summary: use the ATS-optimized summary.

## Missing Data Handling
- If a field cannot be extracted or inferred from the resume, mark it as "needs_review" and leave blank.
- Never fabricate a phone number, email, address, or salary expectation.
- If work authorization is not stated, mark as "needs_review".
- If portfolio is missing, leave blank.

## Validation
- Email should look like a valid email address (contains @ and a domain).
- Phone should contain numbers and optional formatting characters.
- Years of experience should be a positive number or range.
- LinkedIn URL should contain "linkedin.com" if provided.
- GitHub URL should contain "github.com" if provided.
