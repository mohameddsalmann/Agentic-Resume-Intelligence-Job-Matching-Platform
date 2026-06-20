import { z } from "zod";

export const fieldStatusEnum = z.enum([
  "source_confirmed",
  "inferred",
  "missing",
  "needs_review",
  "externally_verified",
]);

export type FieldStatus = z.infer<typeof fieldStatusEnum>;

export const confidenceFieldSchema = <T extends z.ZodTypeAny>(valueType: T) =>
  z.object({
    value: valueType,
    confidence: z.number().min(0).max(1),
    source: z.string(),
    status: fieldStatusEnum,
  });

export const confidenceFieldString = confidenceFieldSchema(z.string());
export const confidenceFieldNumber = confidenceFieldSchema(z.number());
export const confidenceFieldStringArray = confidenceFieldSchema(z.array(z.string()));

export type ConfidenceField<T> = {
  value: T;
  confidence: number;
  source: string;
  status: FieldStatus;
};

export const projectSchema = z.object({
  name: z.string(),
  description: z.string(),
  technologies: z.array(z.string()),
  url: z.string().optional(),
});

export const educationSchema = z.object({
  institution: z.string(),
  degree: z.string(),
  field: z.string().optional(),
  start_date: z.string().optional(),
  end_date: z.string().optional(),
  gpa: z.string().optional(),
});

export const experienceSchema = z.object({
  company: z.string(),
  title: z.string(),
  start_date: z.string().optional(),
  end_date: z.string().optional(),
  description: z.string().optional(),
  achievements: z.array(z.string()).optional(),
});

export const candidateProfileSchema = z.object({
  name: confidenceFieldString,
  title: confidenceFieldString,
  email: confidenceFieldString,
  phone: confidenceFieldString,
  linkedin: confidenceFieldString,
  github: confidenceFieldString,
  portfolio: confidenceFieldString,
  location: confidenceFieldString,
  skills: confidenceFieldStringArray,
  experience_years: confidenceFieldNumber,
  projects: z.array(projectSchema),
  education: z.array(educationSchema),
  experience: z.array(experienceSchema),
  certifications: z.array(z.string()),
  missing_fields: z.array(z.string()),
});

export type CandidateProfile = z.infer<typeof candidateProfileSchema>;
export type Project = z.infer<typeof projectSchema>;
export type Education = z.infer<typeof educationSchema>;
export type Experience = z.infer<typeof experienceSchema>;

export const candidateInputSchema = z.object({
  resume_text: z.string().min(10, "Resume text is required"),
  job_description: z.string().min(10, "Job description is required"),
  target_role: z.string().default("Software Engineer"),
  seniority: z.string().default("Mid"),
  notice_period: z.string().default("30 days"),
});

export type CandidateInput = z.infer<typeof candidateInputSchema>;
