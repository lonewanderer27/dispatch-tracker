import { CalendarOutlined } from '@ant-design/icons'
import { Route } from 'react-router'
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
      <Route path="create" element={<CleaningJobCreate />} />
    </Route>
  ),
}
