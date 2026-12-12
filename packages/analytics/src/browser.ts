/**
 * Browser-only entry (`@habitloop/analytics/browser`): the vendor SDK adapters. Kept out of the
 * main entry so server bundles never see browser SDKs.
 */
export {
  Ga4ClientDestination,
  GTAG_SCRIPT_ORIGIN,
  type Ga4ClientOptions,
  type GtagWindow,
} from './destinations/ga4.client';
export { FirstPartyDestination, type FirstPartyOptions } from './destinations/first-party.client';
