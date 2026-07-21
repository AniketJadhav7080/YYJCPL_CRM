export type UserRole =
  | "super_admin"
  | "director"
  | "hr_manager"
  | "recruiter"
  | "sales_executive"
  | "franchise_owner"
  | "accountant"
  | "client";

export const USER_ROLES: { value: UserRole; label: string }[] = [
  { value: "super_admin", label: "Super Admin" },
  { value: "director", label: "Director" },
  { value: "hr_manager", label: "HR Manager" },
  { value: "recruiter", label: "Recruiter" },
  { value: "sales_executive", label: "Sales Executive" },
  { value: "franchise_owner", label: "Franchise Owner" },
  { value: "accountant", label: "Accountant" },
  { value: "client", label: "Client" },
];

export interface Profile {
  id: string;
  full_name: string | null;
  email: string | null;
  role: UserRole | null;
  phone: string | null;
  avatar_url: string | null;
  is_active: boolean;
  created_at: string;
}

export const PIPELINE_STAGES = [
  "applied",
  "screening",
  "interview_scheduled",
  "selected",
  "offered",
  "joined",
  "rejected",
] as const;

export type PipelineStage = (typeof PIPELINE_STAGES)[number];

export const PIPELINE_STAGE_LABELS: Record<PipelineStage, string> = {
  applied: "Applied",
  screening: "Screening",
  interview_scheduled: "Interview Scheduled",
  selected: "Selected",
  offered: "Offered",
  joined: "Joined",
  rejected: "Rejected",
};
