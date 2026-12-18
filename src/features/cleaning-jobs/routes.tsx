import { lazy } from 'react'
import { CalendarOutlined } from '@ant-design/icons'
import { CanAccess } from '@refinedev/core'
import { Navigate, Route } from 'react-router'
import type { FeatureModule } from '@/shared/featureModule'

const CleaningJobCreate = lazy(() =>
  import('@/features/cleaning-jobs/pages/CleaningJobCreate').then((m) => ({
    default: m.CleaningJobCreate,
  })),
)
const CleaningJobEdit = lazy(() =>
  import('@/features/cleaning-jobs/pages/CleaningJobEdit').then((m) => ({
    default: m.CleaningJobEdit,
  })),
)
const CleaningJobList = lazy(() =>
  import('@/features/cleaning-jobs/pages/CleaningJobList').then((m) => ({
    default: m.CleaningJobList,
  })),
)
const CleaningJobShow = lazy(() =>
  import('@/features/cleaning-jobs/pages/CleaningJobShow').then((m) => ({
    default: m.CleaningJobShow,
  })),
)

export const cleaningJobsFeature: FeatureModule = {
  resource: {
    name: 'cleaning_jobs',
    list: '/cleaning-jobs',
    create: '/cleaning-jobs/create',
    edit: '/cleaning-jobs/edit/:id',
    show: '/cleaning-jobs/show/:id',
    meta: { label: 'Cleaning Jobs', icon: <CalendarOutlined /> },
  },
  routes: (
    <Route path="/cleaning-jobs">
      <Route index element={<CleaningJobList />} />
      {/* Any signed-in role may read a job; the Edit button on the page is hidden for a User. */}
      <Route path="show/:id" element={<CleaningJobShow />} />
      {/* Only an Admin or Super Admin may create a job; anyone else goes back to the list. */}
      <Route
        path="create"
        element={
          <CanAccess
            resource="cleaning_jobs"
            action="create"
            fallback={<Navigate to="/cleaning-jobs" replace />}
          >
            <CleaningJobCreate />
          </CanAccess>
        }
      />
      {/* Only an Admin or Super Admin may change a job; anyone else goes back to the list. */}
      <Route
        path="edit/:id"
        element={
          <CanAccess
            resource="cleaning_jobs"
            action="edit"
            fallback={<Navigate to="/cleaning-jobs" replace />}
          >
            <CleaningJobEdit />
          </CanAccess>
        }
      />
    </Route>
  ),
}
