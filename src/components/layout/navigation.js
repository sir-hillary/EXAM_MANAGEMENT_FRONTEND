import { canReview, hasDuty } from "../../features/settings/accessRules";
import {
  Settings, UserRoundCog, ShieldCheck,
  LayoutDashboard,
  Wallet,
  BriefcaseBusiness,
  Banknote,
  ReceiptText,
  UsersRound,
  School,
  BookOpen,
  ClipboardList,
  FileCheck2,
  ClipboardCheck,
  CalendarCheck,
  ClipboardPenLine,
  CalendarClock,
  Link2,
  Megaphone,
  Bell,
} from "lucide-react";

const ADMIN = ["admin", "SCHOOL_ADMIN"];
const TEACHER = ["teacher", "TEACHER"];
const LEARNER = ["learner", "LEARNER"];
export const GUARDIAN = ["parent", "PARENT", "guardian", "GUARDIAN", "PARENT/GUARDIAN", "PARENT_GUARDIAN"];

const navSections = [
  {
    label: "Workspace",
    roles: [...ADMIN, ...TEACHER,"staff"],
    items: [
      { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard, roles: [...ADMIN, ...TEACHER,"staff"] },
      { to: "/students", label: "My students", icon: UsersRound, roles: TEACHER },
      { to: "/assessments", label: "My assessments", keywords: "marks", icon: ClipboardCheck, roles: TEACHER },
    ],
  },
  {
    label: "School Management",
    roles: ADMIN,
    items: [
      { to: "/students", label: "Students & admissions", icon: UsersRound, roles: ADMIN },
      { to: "/finance", label: "Finance", keywords: "fees payments receipts M-Pesa reminders", icon: Wallet, roles: ADMIN },
      { to: "/accounting", label: "Expenses & accounting", keywords: "vouchers petty cash suppliers budgets income expenditure audit", icon: ReceiptText, roles: ADMIN },
      { to: "/academic-admin", label: "Academic administration", icon: School, roles: ADMIN },
      { to: "/teaching", label: "Teaching & staff", icon: Link2, roles: ADMIN },
      { to: "/hr", label: "Staff & HR", keywords: "employees departments employment attendance leave", icon: BriefcaseBusiness, roles: ADMIN },
      { to: "/payroll", label: "Payroll", keywords: "salary welfare statutory deductions payslips", icon: Banknote, roles: ADMIN },
    ],
  },
  {
    label: "Examinations & Results",
    roles: ADMIN,
    items: [
      { to: "/examinations", label: "Examinations", icon: FileCheck2, roles: ADMIN },
      { to: "/assessment-management", label: "Assessment management", icon: ClipboardCheck, roles: ADMIN },
      { to: "/result-review", label: "Result review", icon: ClipboardList, roles: ADMIN },
    ],
  },
  {
    label: "Daily Operations",
    roles: ADMIN,
    items: [
      { to: "/attendance", label: "Attendance", icon: CalendarCheck, roles: ADMIN },
      { to: "/incidents", label: "Incidents", icon: ClipboardPenLine, roles: ADMIN },
      { to: "/scheduling", label: "Scheduling", keywords: "timetable lessons", icon: CalendarClock, roles: ADMIN },
      { to: "/communications", label: "Communications", keywords: "news announcements", icon: Megaphone, roles: ADMIN },
    ],
  },
  {
    label: "Teaching & Results",
    roles: TEACHER,
    items: [
      { to: "/result-review", label: "Assigned results", icon: ClipboardList, roles: TEACHER },
      { to: "/attendance", label: "Attendance", icon: CalendarCheck, roles: TEACHER },
      { to: "/incidents", label: "Incidents", icon: ClipboardPenLine, roles: TEACHER },
      { to: "/scheduling", label: "Scheduling", keywords: "timetable lessons", icon: CalendarClock, roles: TEACHER },
    ],
  },
  {
    label: "My Workspace",
    roles: LEARNER,
    items: [
      { to: "/my-results", label: "My results", icon: BookOpen, roles: LEARNER },
      { to: "/attendance", label: "Attendance", icon: CalendarCheck, roles: LEARNER },
      { to: "/incidents", label: "Incidents", icon: ClipboardPenLine, roles: LEARNER },
    ],
  },
  {
    label: "Family Workspace",
    roles: GUARDIAN,
    items: [
      { to: "/family", label: "Family home", keywords: "parent fees statement children", icon: LayoutDashboard, roles: GUARDIAN },
      { to: "/students", label: "Admissions & consent", icon: UsersRound, roles: GUARDIAN },
      { to: "/my-results", label: "Linked learner results", icon: BookOpen, roles: GUARDIAN },
      { to: "/attendance", label: "Attendance", icon: CalendarCheck, roles: GUARDIAN },
      { to: "/incidents", label: "Incidents", icon: ClipboardPenLine, roles: GUARDIAN },
    ],
  },
  {
    label: "Communications",
    roles: [...TEACHER, ...LEARNER, ...GUARDIAN],
    items: [
      {
        to: "/communications",
        label: "Communications",
        icon: Megaphone,
        roles: [...TEACHER, ...LEARNER, ...GUARDIAN],
      },
      {
        to: "/notifications",
        label: "Notifications",
        icon: Bell,
        showUnreadBadge: true,
        roles: [...TEACHER, ...LEARNER, ...GUARDIAN],
      },
    ],
  },
  {
    label: "Settings",
    items: [
      { to: "/settings", label: "School settings", icon: Settings, roles: ADMIN },
      { to: "/users", label: "User management", icon: UserRoundCog, roles: ADMIN },
      { to: "/account", label: "Account security", icon: ShieldCheck, roles: [...ADMIN,...TEACHER,...LEARNER,...GUARDIAN,"staff"] },
    ],
  },
];

export function navigationFor(role, roles = [], access) {
  const hasRole = (requiredRoles) =>
    requiredRoles.some((requiredRole) => roles.includes(requiredRole) || requiredRole === role);
  const seenDestinations = new Set();
  const visibleSections = navSections
    .filter((section) => !section.roles || hasRole(section.roles))
    .map((section) => ({
      ...section,
      items: section.items.filter((item) => {
        if (seenDestinations.has(item.to) || !hasRole(item.roles)) return false;
        seenDestinations.add(item.to);
        return true;
      }),
    }))
    .filter((section) => section.items.length > 0);

  if (hasRole(TEACHER) && !hasRole(ADMIN) && canReview(access)) {
    const group = visibleSections.find(section => section.items.some(item => item.to === "/result-review"));
    group?.items.push({to:"/readiness", label:"Exam readiness", icon:ClipboardCheck, roles:TEACHER});
  }
  if (!hasRole(ADMIN) && hasRole([...TEACHER,"staff"])) {
    const items = [
      ["hr.read","/hr","Staff & HR",BriefcaseBusiness],
      ["finance.read","/finance","Finance",Wallet],
      ["payroll.prepare","/payroll","Payroll preview",Banknote],
      ["admissions.manage","/students","Admissions",UsersRound],
    ].filter(([permission,to]) => !seenDestinations.has(to) && hasDuty(access,permission))
      .map(([,to,label,icon]) => ({to,label,icon}));
    if (!hasRole(TEACHER) && canReview(access))
      items.push({to:"/readiness",label:"Exam readiness",icon:ClipboardCheck});
    if (items.length) visibleSections.splice(1,0,{label:"Responsibilities",items});
  }
  return visibleSections;
}
