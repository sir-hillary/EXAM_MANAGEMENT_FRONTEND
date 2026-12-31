import { lazy, Suspense } from "react";
import SchoolBranding from "./SchoolBranding";
import { ActivateTeacher } from "./features/teaching/TeacherInvitations";
import { BrowserRouter, Navigate, Route, Routes, useSearchParams } from "react-router-dom";

import { AuthProvider } from "./context/AuthContext";

import ProtectedRoute from "./components/ProtectedRoute";
import AppShell from "./components/layout/AppShell";

import AuthPage from "./pages/auth/AuthPage";
import { GUARDIAN } from "./components/layout/navigation";
import Unauthorized from "./pages/Unauthorized";
import NotFound from "./pages/NotFound";

const Dashboard = lazy(() => import("./pages/Dashboard"));
const ResultReview = lazy(() => import("./features/results/ResultReview"));
const Readiness = lazy(() => import("./features/results/Readiness"));
const LearnerResults = lazy(() => import("./features/results/LearnerResults"));
const AcademicAdmin = lazy(() => import("./features/academic/AcademicAdmin"));
const TeachingManagement = lazy(() => import("./features/teaching/TeachingManagement"));
const ExaminationManagement = lazy(() => import("./features/examinations/ExaminationManagement"));
const ExaminationDetail = lazy(() => import("./features/examinations/ExaminationDetail"));
const AssessmentWorkspace = lazy(() => import("./features/assessments/AssessmentWorkspace"));
const PaperAssessment = lazy(() => import("./features/assessments/PaperAssessment"));
const AssessmentManagement = lazy(() => import("./features/assessments/AssessmentManagement"));
const Incidents = lazy(() => import("./features/incidents/Incidents"));
const Attendance = lazy(() => import("./features/attendance/Attendance"));
const Communications = lazy(() => import("./features/communications/Communications"));
const NotificationInbox = lazy(() => import("./features/communications/NotificationInbox"));
const SchedulingPage = lazy(() => import("./features/scheduling/SchedulingPage"));
const FamilyHome = lazy(() => import("./features/family/FamilyHome"));
const ExamTemplates = lazy(() => import("./features/examinations/templates/ExamTemplates"));
const DivisionExams = lazy(() => import("./features/examinations/division/DivisionExams"));
const DivisionAssessments = lazy(() => import("./features/assessments/DivisionAssessments"));
const DivisionResults = lazy(() => import("./features/results/division/DivisionResults"));
const TermResults = lazy(() => import("./features/results/division/TermResults"));
const Accounting = lazy(() => import("./features/accounting/Accounting"));
const Payroll = lazy(() => import("./features/payroll/Payroll"));
const StaffHR = lazy(() => import("./features/hr/StaffHR"));
const OperationalReadiness = lazy(() => import("./features/settings/OperationalReadiness"));
const SchoolOnboarding = lazy(() => import("./features/settings/SchoolOnboarding"));
const SchoolSettings = lazy(() => import("./features/settings/SchoolSettings"));
const UserManagement = lazy(() => import("./features/settings/UserManagement"));
const Account = lazy(() => import("./features/settings/Account"));
const Finance = lazy(() => import("./features/school/Finance"));
const Students = lazy(() => import("./features/school/Students"));

const App = () => {
  return (
    <BrowserRouter>
      <AuthProvider>
        <SchoolBranding>
        <Routes>
          {/* ─────────────────────────────────────────────────────────────
              Public routes
          ───────────────────────────────────────────────────────────── */}
          <Route path="/activate-guardian" element={<ActivateTeacher guardian />} />
          <Route path="/activate-admin" element={<ActivateTeacher administrator />} />
          <Route path="/activate-staff" element={<ActivateTeacher staff />} />
          <Route path="/activate-teacher" element={<ActivateTeacher />} />
          <Route path="/login" element={<AuthPage />} />
          <Route path="/unauthorized" element={<Unauthorized />} />

          {/* ─────────────────────────────────────────────────────────────
              Authenticated application
          ───────────────────────────────────────────────────────────── */}
          <Route element={<ProtectedRoute />}>
            <Route element={<AppShell />}>

              <Route element={<ProtectedRoute allowedRoles={["admin", "SCHOOL_ADMIN", "teacher", "TEACHER", "parent", "PARENT", "guardian", "GUARDIAN", "PARENT/GUARDIAN"]} permission="admissions.manage" />}>
                <Route path="/students" element={<Suspense fallback={<p role="status">Loading students…</p>}><Students /></Suspense>} />
              </Route>
              <Route path="/account" element={<Suspense fallback={<p role="status">Loading account…</p>}><Account /></Suspense>} />
              <Route element={<ProtectedRoute allowedRoles={["admin","SCHOOL_ADMIN"]} permission="hr.read" />}>
                <Route path="/hr" element={<Suspense fallback={<p role="status">Loading staff…</p>}><StaffHR /></Suspense>} />
              </Route>
              <Route element={<ProtectedRoute allowedRoles={["admin","SCHOOL_ADMIN"]} permission="payroll.prepare" />}>
                <Route path="/payroll" element={<Suspense fallback={<p role="status">Loading payroll…</p>}><Payroll /></Suspense>} />
              </Route>
              <Route element={<ProtectedRoute allowedRoles={["admin","SCHOOL_ADMIN"]} permission="finance.read" />}>
                <Route path="/finance" element={<Suspense fallback={<p role="status">Loading finance…</p>}><Finance /></Suspense>} />
              </Route>
              <Route element={<ProtectedRoute allowedRoles={["admin","SCHOOL_ADMIN","teacher","TEACHER","staff"]} />}>
                <Route path="/readiness" element={<Readiness />} />
              </Route>
              <Route path="/dashboard" element={<Dashboard />} />
              <Route element={<ProtectedRoute allowedRoles={GUARDIAN} />}>
                <Route path="/family" element={<Suspense fallback={<p role="status">Loading family…</p>}><FamilyHome /></Suspense>} />
              </Route>
              <Route element={<ProtectedRoute allowedRoles={["learner", "LEARNER", "parent", "PARENT", "guardian", "GUARDIAN", "PARENT/GUARDIAN"]} />}>
                <Route path="/my-results" element={<LearnerResults />} />
              </Route>
              <Route element={<ProtectedRoute allowedRoles={["admin", "SCHOOL_ADMIN", "teacher", "TEACHER"]} />}>
                <Route path="/result-review" element={<ResultReview />} />
                <Route path="/assessments/division/:paperId?" element={<Suspense fallback={<p role="status">Loading papers…</p>}><DivisionAssessments /></Suspense>} />
              </Route>
              <Route element={<ProtectedRoute allowedRoles={["teacher", "TEACHER"]} />}>
                <Route path="/assessments" element={<AssessmentWorkspace />} />
              </Route>
              <Route element={<ProtectedRoute allowedRoles={["admin", "SCHOOL_ADMIN", "teacher", "TEACHER"]} />}>
                <Route path="/scheduling" element={<SchedulingPage />} />
              </Route>
              <Route element={<ProtectedRoute allowedRoles={["admin", "SCHOOL_ADMIN", "teacher", "TEACHER", "learner", "LEARNER", "parent", "PARENT", "guardian", "GUARDIAN", "PARENT/GUARDIAN"]} />}>
                <Route path="/incidents" element={<Incidents />} />
                <Route path="/attendance" element={<Attendance />} />
                <Route path="/communications" element={<Communications />} />
                <Route path="/notifications" element={<NotificationInbox />} />
              </Route>
              <Route element={<ProtectedRoute allowedRoles={["teacher", "TEACHER", "admin", "SCHOOL_ADMIN"]} />}>
                <Route
                  path="/assessments/examinations/:examinationId/classes/:classId/subjects/:subjectId/papers/:paperId"
                  element={<PaperAssessment />}
                />
              </Route>

              <Route
                element={<ProtectedRoute allowedRoles={["admin", "SCHOOL_ADMIN"]} />}
              >
                <Route path="/accounting" element={<Suspense fallback={<p role="status">Loading accounting…</p>}><Accounting /></Suspense>} />
                <Route path="/settings/readiness" element={<Suspense fallback={<p role="status">Loading launch checks…</p>}><OperationalReadiness /></Suspense>} />
                <Route path="/settings/setup" element={<Suspense fallback={<p role="status">Loading school setup…</p>}><SchoolOnboarding /></Suspense>} />
                <Route path="/settings" element={<Suspense fallback={<p role="status">Loading settings…</p>}><SchoolSettings /></Suspense>} />
                <Route path="/settings/fee-plans" element={<Suspense fallback={<p role="status">Loading fee plans…</p>}><Students initialView="Fee plans" /></Suspense>} />
                <Route path="/users" element={<Suspense fallback={<p role="status">Loading users…</p>}><UserManagement /></Suspense>} />
                <Route path="/academic-admin" element={<AcademicRoute />} />
                <Route path="/teaching" element={<TeachingManagement />} />
                <Route path="/examinations" element={<ExaminationManagement />} />
                <Route path="/examinations/templates" element={<Suspense fallback={<p role="status">Loading templates…</p>}><ExamTemplates /></Suspense>} />
                <Route path="/examinations/division/:id?" element={<Suspense fallback={<p role="status">Loading division exams…</p>}><DivisionExams /></Suspense>} />
                <Route path="/division-results/:id?" element={<Suspense fallback={<p role="status">Loading results…</p>}><DivisionResults /></Suspense>} />
                <Route path="/term-results" element={<Suspense fallback={<p role="status">Loading term results…</p>}><TermResults /></Suspense>} />
                <Route path="/examinations/:examinationId" element={<ExaminationDetail />} />
                <Route path="/teaching/teachers" element={<TeachingManagement initialSection="teachers" />} />
                <Route path="/teaching/subjects" element={<TeachingManagement initialSection="subjects" />} />
                <Route path="/teaching/offerings" element={<TeachingManagement initialSection="offerings" />} />
                <Route path="/teachers/*" element={<Navigate to="/teaching/teachers" replace />} />
                <Route path="/subjects/*" element={<Navigate to="/teaching/subjects" replace />} />
                <Route path="/assignments" element={<Navigate to="/teaching/offerings" replace />} />
                <Route path="/assessment-management" element={<AssessmentManagement />} />
                {/* Old bookmarks return to a collection. Integer IDs never identify a UUID record. */}
                <Route path="/classes/*" element={<Navigate to="/academic-admin" replace />} />
                <Route path="/exams/*" element={<Navigate to="/examinations" replace />} />
                <Route path="/exam-fees/*" element={<Navigate to="/finance" replace />} />
                <Route path="/teacher-subjects/*" element={<Navigate to="/teaching/offerings" replace />} />
                <Route path="/class-subjects/*" element={<Navigate to="/teaching/offerings" replace />} />
                <Route path="/banners" element={<Navigate to="/settings" replace />} />
              </Route>
            </Route>
          </Route>

          {/* ─────────────────────────────────────────────────────────────
              Fallback routes
          ───────────────────────────────────────────────────────────── */}
          <Route
            path="/"
            element={
              <Navigate
                to="/dashboard"
                replace
              />
            }
          />

          <Route
            path="*"
            element={<NotFound />}
          />
        </Routes>
        </SchoolBranding>
      </AuthProvider>
    </BrowserRouter>
  );
};

export default App;
function AcademicRoute() {
  const [params] = useSearchParams();
  return <AcademicAdmin key={params.toString()} section={params.get("section")} division={params.get("division")} />;
}
