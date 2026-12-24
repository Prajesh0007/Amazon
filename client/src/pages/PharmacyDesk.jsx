import PrescriptionChecks, { IngredientChecks } from '../components/PrescriptionChecks';
import { PageHead } from '../components/ui';
import { useTitle } from '../lib/hooks';

export default function PharmacyDesk() {
  useTitle('Pharmacy desk');
  return (
    <div className="wrap py-8">
      <PageHead title="Pharmacy desk" scene={{ scene: 'hub', id: 'Pharmacy' }}>Prescriptions waiting for you, oldest first.</PageHead>
      <PrescriptionChecks />
      <IngredientChecks />
    </div>
  );
}
