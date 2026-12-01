import { CalendarOutlined } from '@ant-design/icons'
import { CanAccess } from '@refinedev/core'
import { Navigate, Route } from 'react-router'
import type { FeatureModule } from '@/shared/featureModule'
import { CleaningJobCreate } from '@/features/cleaning-jobs/pages/CleaningJobCreate'
import { CleaningJobList } from '@/features/cleaning-jobs/pages/CleaningJobList'

export const cleaningJobsFeature: FeatureModule = {
  resource: {
    name: 'cleaning_jobs',
    list: '/cleaning-jobs',
    create: '/cleaning-jobs/create',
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
    </Route>
  ),
}
