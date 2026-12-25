import { ActivateTeacher } from "./features/teaching/TeacherInvitations";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";

import { AuthProvider } from "./context/AuthContext";

import ProtectedRoute from "./components/ProtectedRoute";
import AppShell from "./components/layout/AppShell";

import AuthPage from "./pages/auth/AuthPage";
import Dashboard from "./pages/Dashboard";
import Unauthorized from "./pages/Unauthorized";
import NotFound from "./pages/NotFound";

import ResultReview from "./features/results/ResultReview";
import LearnerResults from "./features/results/LearnerResults";
import { lazy, Suspense } from "react";
import AcademicAdmin from "./features/academic/AcademicAdmin";
import TeachingManagement from "./features/teaching/TeachingManagement";
import ExaminationManagement from "./features/examinations/ExaminationManagement";
import ExaminationDetail from "./features/examinations/ExaminationDetail";
import AssessmentWorkspace from "./features/assessments/AssessmentWorkspace";
import PaperAssessment from "./features/assessments/PaperAssessment";
import AssessmentManagement from "./features/assessments/AssessmentManagement";
import Attendance from "./features/attendance/Attendance";
import Communications from "./features/communications/Communications";
import NotificationInbox from "./features/communications/NotificationInbox";
import SchedulingPage from "./features/scheduling/SchedulingPage";

const Finance = lazy(() => import("./features/school/Finance"));
const Students = lazy(() => import("./features/school/Students"));

const App = () => {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          {/* ─────────────────────────────────────────────────────────────
              Public routes
          ───────────────────────────────────────────────────────────── */}
          <Route path="/activate-teacher" element={<ActivateTeacher />} />
          <Route path="/login" element={<AuthPage />} />
          <Route path="/unauthorized" element={<Unauthorized />} />

          {/* ─────────────────────────────────────────────────────────────
              Authenticated application
          ───────────────────────────────────────────────────────────── */}
          <Route element={<ProtectedRoute />}>
            <Route element={<AppShell />}>

              <Route element={<ProtectedRoute allowedRoles={["admin", "SCHOOL_ADMIN", "teacher", "TEACHER", "parent", "PARENT", "guardian", "GUARDIAN", "PARENT/GUARDIAN"]} />}>
                <Route path="/students" element={<Suspense fallback={<p role="status">Loading students…</p>}><Students /></Suspense>} />
              </Route>
              <Route path="/dashboard" element={<Dashboard />} />
              <Route element={<ProtectedRoute allowedRoles={["learner", "LEARNER", "parent", "PARENT", "guardian", "GUARDIAN", "PARENT/GUARDIAN"]} />}>
                <Route path="/my-results" element={<LearnerResults />} />
              </Route>
              <Route element={<ProtectedRoute allowedRoles={["admin", "SCHOOL_ADMIN", "teacher", "TEACHER"]} />}>
                <Route path="/result-review" element={<ResultReview />} />
              </Route>
              <Route element={<ProtectedRoute allowedRoles={["teacher", "TEACHER"]} />}>
                <Route path="/assessments" element={<AssessmentWorkspace />} />
              </Route>
              <Route element={<ProtectedRoute allowedRoles={["admin", "SCHOOL_ADMIN", "teacher", "TEACHER"]} />}>
                <Route path="/scheduling" element={<SchedulingPage />} />
              </Route>
              <Route element={<ProtectedRoute allowedRoles={["admin", "SCHOOL_ADMIN", "teacher", "TEACHER", "learner", "LEARNER", "parent", "PARENT", "guardian", "GUARDIAN", "PARENT/GUARDIAN"]} />}>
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
                <Route path="/finance" element={<Suspense fallback={<p role="status">Loading finance…</p>}><Finance /></Suspense>} />
                <Route path="/academic-admin" element={<AcademicAdmin />} />
                <Route path="/teaching" element={<TeachingManagement />} />
                <Route path="/examinations" element={<ExaminationManagement />} />
                <Route path="/examinations/:examinationId" element={<ExaminationDetail />} />
                <Route path="/teaching/teachers" element={<TeachingManagement initialSection="teachers" />} />
                <Route path="/teaching/subjects" element={<TeachingManagement initialSection="subjects" />} />
                <Route path="/teaching/offerings" element={<TeachingManagement initialSection="offerings" />} />
                <Route path="/teachers" element={<Navigate to="/teaching/teachers" replace />} />
                <Route path="/subjects" element={<Navigate to="/teaching/subjects" replace />} />
                <Route path="/assignments" element={<Navigate to="/teaching/offerings" replace />} />
                <Route path="/assessment-management" element={<AssessmentManagement />} />
                <Route path="/classes" element={<Navigate to="/academic-admin" replace />} />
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
      </AuthProvider>
    </BrowserRouter>
  );
};

export default App;