import type { FeatureModule } from '@/shared/featureModule'
import { areasFeature } from '@/features/areas/routes'
import { cleanersFeature } from '@/features/cleaners/routes'
import { cleaningJobsFeature } from '@/features/cleaning-jobs/routes'
import { cleaningStatusesFeature } from '@/features/cleaning-statuses/routes'
import { cleaningTypesFeature } from '@/features/cleaning-types/routes'
import { clientsFeature } from '@/features/clients/routes'
import { companiesFeature } from '@/features/companies/routes'
import { dashboardFeature } from '@/features/dashboard/routes'
import { invoicesFeature } from '@/features/invoices/routes'
import { itemsFeature } from '@/features/items/routes'
import { profileFeature } from '@/features/profile/routes'
import { recurringTypesFeature } from '@/features/recurring-types/routes'
import { usersFeature } from '@/features/users/routes'

// Every feature the app mounts. The sidebar shows them in this order.
export const features: FeatureModule[] = [
  dashboardFeature,
  usersFeature,
  companiesFeature,
  clientsFeature,
  cleanersFeature,
  cleaningTypesFeature,
  cleaningStatusesFeature,
  recurringTypesFeature,
  areasFeature,
  itemsFeature,
  cleaningJobsFeature,
  invoicesFeature,
  profileFeature,
]
