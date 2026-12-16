import { z } from "zod";

const outcomes = ["ASSESSED", "ABSENT", "NOT_ASSESSED", "INCOMPLETE"];

export const reopenPaperSchema = z.object({
  reason: z.string().trim().min(1, "A reopening reason is required").max(1000, "Reason cannot exceed 1000 characters"),
});

export const assessmentDraftSchema = (maximumMarks) =>
  z.object({
    assessment_outcome: z.enum(outcomes),
    marks_obtained: z.string(),
    reason: z.string().max(1000, "Explanation cannot exceed 1000 characters"),
  }).superRefine((draft, context) => {
    const hasMarks = draft.marks_obtained.trim() !== "";
    const marks = hasMarks ? Number(draft.marks_obtained) : null;
    if (hasMarks && (!Number.isFinite(marks) || marks < 0 || marks > maximumMarks)) {
      context.addIssue({
        code: "custom",
        path: ["marks_obtained"],
        message: `Marks must be between 0 and ${maximumMarks}`,
      });
    }

    if (draft.assessment_outcome === "ASSESSED" && !hasMarks) {
      context.addIssue({
        code: "custom",
        path: ["marks_obtained"],
        message: "Marks are required for an assessed learner",
      });
    }
    if (draft.assessment_outcome === "ABSENT" && hasMarks && marks !== 0) {
      context.addIssue({
        code: "custom",
        path: ["marks_obtained"],
        message: "An absent learner must have zero marks",
      });
    }
    if (draft.assessment_outcome === "NOT_ASSESSED" && hasMarks) {
      context.addIssue({
        code: "custom",
        path: ["marks_obtained"],
        message: "Exempt assessments cannot have earned marks",
      });
    }
    if (
      ["NOT_ASSESSED", "INCOMPLETE"].includes(draft.assessment_outcome) &&
      !draft.reason.trim()
    ) {
      context.addIssue({
        code: "custom",
        path: ["reason"],
        message: draft.assessment_outcome === "NOT_ASSESSED"
          ? "A reason is required for an exempt assessment"
          : "An explanation is required for an incomplete assessment",
      });
    }
  }).transform((draft) => {
    const hasMarks = draft.marks_obtained.trim() !== "";
    const marks = hasMarks ? Number(draft.marks_obtained) : null;
    return {
      assessment_outcome: draft.assessment_outcome,
      marks_obtained: draft.assessment_outcome === "ABSENT"
        ? 0
        : draft.assessment_outcome === "NOT_ASSESSED"
          ? null
          : marks,
      reason: ["NOT_ASSESSED", "INCOMPLETE"].includes(draft.assessment_outcome)
        ? draft.reason.trim()
        : null,
    };
  });

export const assessmentOutcomes = outcomes;
