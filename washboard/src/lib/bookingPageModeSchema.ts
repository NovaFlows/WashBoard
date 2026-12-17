import { z } from 'zod'
import { BOOKING_PAGE_MODES } from './bookingPageMode'

// À importer par les routes seulement : zod ne doit pas partir vers les écrans (voir `bookingPageMode.ts`).
export const BookingPageModeSchema = z.enum(BOOKING_PAGE_MODES)
