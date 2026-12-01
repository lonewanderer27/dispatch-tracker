import type { FeatureModule } from '@/shared/featureModule'
import { areasFeature } from '@/features/areas/routes'
import { cleanersFeature } from '@/features/cleaners/routes'
import { cleaningJobsFeature } from '@/features/cleaning-jobs/routes'
import { cleaningStatusesFeature } from '@/features/cleaning-statuses/routes'
import { cleaningTypesFeature } from '@/features/cleaning-types/routes'
import { clientsFeature } from '@/features/clients/routes'
import { companiesFeature } from '@/features/companies/routes'
import { contactsFeature } from '@/features/contacts/routes'
import { dashboardFeature } from '@/features/dashboard/routes'
import { itemsFeature } from '@/features/items/routes'
import { profileFeature } from '@/features/profile/routes'
import { usersFeature } from '@/features/users/routes'

// Every feature the app mounts. The sidebar shows them in this order.
export const features: FeatureModule[] = [
  dashboardFeature,
  usersFeature,
  companiesFeature,
  clientsFeature,
  contactsFeature,
  cleanersFeature,
  cleaningTypesFeature,
  cleaningStatusesFeature,
  areasFeature,
  itemsFeature,
  cleaningJobsFeature,
  profileFeature,
]
