from app.core.errors import AppError, ConflictError, NotFoundError


class PlanNotFoundError(NotFoundError):
    code = "PLAN_NOT_FOUND"
    detail = "Plan not found"


class NoActivePlanError(NotFoundError):
    code = "NO_ACTIVE_PLAN"
    detail = "No active plan"


class PlanArchivedError(ConflictError):
    code = "PLAN_ARCHIVED"
    detail = "Archived plan cannot be modified"


class PlanIncompleteError(ConflictError):
    code = "PLAN_INCOMPLETE"
    detail = "All weeks of the plan must be generated before activation"


class InvalidPlanError(AppError):
    status_code = 422
    code = "INVALID_PLAN"
    detail = "Invalid plan"


class UnsupportedConfigError(ConflictError):
    code = "UNSUPPORTED_CONFIG"
    detail = "The plan's model config is not supported by the analysis"


class PlanHasWorkoutsError(ConflictError):
    code = "PLAN_HAS_WORKOUTS"
    detail = "The weeks of a plan with workouts cannot be changed - create a new plan instead"


class PlanExerciseNotFoundError(NotFoundError):
    code = "PLAN_EXERCISE_NOT_FOUND"
    detail = "The plan has no such exercise entry"


class ExerciseInSessionError(ConflictError):
    code = "EXERCISE_IN_SESSION"
    detail = "The exercise is already in this session"
