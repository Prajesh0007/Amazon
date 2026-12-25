import PinPicker from './PinPicker';
import { Field } from './ui';

/** The same address form at checkout and in the profile, matching what the server accepts. */
export default function AddressFields({ value, onChange, errors = {}, prefix = '' }) {
  const bind = (name) => ({ value: value[name] || '', onChange: (event) => onChange({ ...value, [name]: event.target.value, at: undefined }), error: errors[prefix + name], required: true });
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field className="sm:col-span-2" label="Street address" autoComplete="street-address" placeholder="12 Hill Road, Bandra West" minLength={4} maxLength={200} {...bind('address')} />
      <Field label="City" autoComplete="address-level2" maxLength={80} {...bind('city')} />
      <Field label="PIN code" autoComplete="postal-code" inputMode="numeric" pattern="[1-9][0-9]{5}" maxLength={6} title="Six digits, like 400050" {...bind('postalCode')} />
      <PinPicker className="sm:col-span-2" value={value.at} onChange={(at) => onChange({ ...value, at })} />
    </div>
  );
}
