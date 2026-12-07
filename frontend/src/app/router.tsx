import { createBrowserRouter, Navigate } from "react-router";

import { GuestOnly } from "@/features/auth/components/GuestOnly";
import { RequireAuth } from "@/features/auth/components/RequireAuth";
import { LoginPage } from "@/features/auth/pages/LoginPage";
import { RegisterPage } from "@/features/auth/pages/RegisterPage";
import { CatalogLayout } from "@/features/catalog/CatalogLayout";
import { EquipmentPage } from "@/features/catalog/equipment/pages/EquipmentPage.tsx";
import { ExerciseDetailDialog } from "@/features/catalog/exercises/pages/ExerciseDetailDialog.tsx";
import { ExercisesPage } from "@/features/catalog/exercises/pages/ExercisesPage.tsx";
import { MusclesPage } from "@/features/catalog/muscles/pages/MusclesPage.tsx";
import { AnalysisPage } from "@/features/plan/pages/AnalysisPage";
import { BaseWeekPage } from "@/features/plan/pages/BaseWeekPage";
import { PlanLayout } from "@/features/plan/pages/PlanLayout";
import { PlansPage } from "@/features/plan/pages/PlansPage";
import { WeeksPage } from "@/features/plan/pages/WeeksPage";
import { ProfilePage } from "@/features/profile/pages/ProfilePage";
import { WorkoutsPage } from "@/features/workout/pages/WorkoutsPage.tsx";
import { WorkoutPage } from "@/features/workout/pages/WorkoutPage.tsx";
import { AppLayout } from "@/layouts/AppLayout";
import { AuthLayout } from "@/layouts/AuthLayout";
import { NotFoundPage } from "@/pages/NotFoundPage";
import { GeneratorPage } from "@/features/generator/pages/GeneratorPage";
import { RequireProfile } from "@/features/profile/components/RequireProfile";
import { OnboardingPage } from "@/features/profile/pages/OnboardingPage";
import { StartPage } from "@/features/home/pages/StartPage";
import { PrivacyPage } from "@/pages/PrivacyPage.tsx";

export const router = createBrowserRouter([
  // Public
  { path: "/privacy", element: <PrivacyPage /> },
  {
    element: <AuthLayout />,
    children: [
      {
        element: <GuestOnly />,
        children: [
          { path: "/login", element: <LoginPage /> },
          { path: "/register", element: <RegisterPage /> },
        ],
      },
    ],
  },
  // Signed in
  {
    element: <RequireAuth />,
    children: [
      { path: "/onboarding", element: <OnboardingPage /> },
      {
        element: <RequireProfile />,
        children: [
          {
            element: <AppLayout />,
            children: [
              { path: "/", element: <StartPage /> },
              { path: "/plans", element: <PlansPage /> },
              { path: "/plans/generate", element: <GeneratorPage /> },
              {
                path: "/plans/:planId",
                element: <PlanLayout />,
                children: [
                  { index: true, element: <BaseWeekPage /> },
                  { path: "weeks", element: <WeeksPage /> },
                  { path: "analysis", element: <AnalysisPage /> },
                ],
              },
              {
                path: "/catalog",
                element: <CatalogLayout />,
                children: [
                  { index: true, element: <Navigate to="exercises" replace /> },
                  {
                    path: "exercises",
                    element: <ExercisesPage />,
                    children: [{ path: ":exerciseId", element: <ExerciseDetailDialog /> }],
                  },
                  { path: "muscles", element: <MusclesPage /> },
                  { path: "equipment", element: <EquipmentPage /> },
                ],
              },
              { path: "/workout", element: <WorkoutsPage /> },
              { path: "/profile", element: <ProfilePage /> },
            ],
          },
        ],
      },
      { path: "/workout/:workoutId", element: <WorkoutPage /> },
    ],
  },
  { path: "*", element: <NotFoundPage /> },
]);
