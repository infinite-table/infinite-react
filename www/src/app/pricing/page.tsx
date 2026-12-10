import { PricingPage } from '@www/components/PricingPage';
import { PRICING_DESCRIPTION } from '@www/components/PricingPage/priceCalculator';
import { asMeta } from '@www/utils/asMeta';

export const metadata = asMeta({
  title:
    'Infinite Table DataGrid for React, Vue and Angular — One License — Infinite Applications.',
  description: PRICING_DESCRIPTION,
}, 'pricing');
export default function Pricing() {
  return <PricingPage />;
}
