import { CalendarOutlined } from '@ant-design/icons'
import { CanAccess } from '@refinedev/core'
import { Navigate, Route } from 'react-router'
import type { FeatureModule } from '@/shared/featureModule'
import { CleaningJobCreate } from '@/features/cleaning-jobs/pages/CleaningJobCreate'
import { CleaningJobEdit } from '@/features/cleaning-jobs/pages/CleaningJobEdit'
import { CleaningJobList } from '@/features/cleaning-jobs/pages/CleaningJobList'

export const cleaningJobsFeature: FeatureModule = {
  resource: {
    name: 'cleaning_jobs',
    list: '/cleaning-jobs',
    create: '/cleaning-jobs/create',
    edit: '/cleaning-jobs/edit/:id',
    meta: { label: 'Cleaning Jobs', icon: <CalendarOutlined /> },
  },
  routes: (
    <Route path="/cleaning-jobs">
      <Route index element={<CleaningJobList />} />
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
