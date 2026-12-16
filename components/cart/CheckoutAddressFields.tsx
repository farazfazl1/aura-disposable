import { cityMaxLength, streetMaxLength, usStates, zipCodePattern, type CheckoutAddress } from "@/lib/checkout-address"

type CheckoutAddressFieldsProps = {
  kind: "shipping" | "billing"
  address: CheckoutAddress
  onChange: (address: CheckoutAddress) => void
  inputClass: string
}

const labelClass = "grid min-w-0 gap-1.5 text-sm font-medium text-[#536057]"

export default function CheckoutAddressFields({ kind, address, onChange, inputClass }: CheckoutAddressFieldsProps) {
  const isShipping = kind === "shipping"
  const states = isShipping ? usStates.filter(([code]) => code === "CA") : usStates

  return (
    <fieldset className="grid min-w-0 grid-cols-2 gap-x-3 gap-y-4">
      <legend className="mb-2 text-sm font-semibold text-[#17201b]">
        {isShipping ? "Delivery address" : "Card billing address"}
      </legend>
      <label className={`${labelClass} col-span-2`}>
        Street address
        <input
          name={`${kind}-street`}
          required
          value={address.street}
          onChange={(event) => onChange({ ...address, street: event.target.value })}
          className={inputClass}
          maxLength={streetMaxLength}
          autoComplete={`${kind} address-line1`}
          placeholder="Street and unit number"
        />
      </label>
      <label className={`${labelClass} col-span-2`}>
        City
        <input
          name={`${kind}-city`}
          required
          value={address.city}
          onChange={(event) => onChange({ ...address, city: event.target.value })}
          className={inputClass}
          maxLength={cityMaxLength}
          autoComplete={`${kind} address-level2`}
        />
      </label>
      <label className={labelClass}>
        State
        <select
          name={`${kind}-state`}
          required
          value={address.state}
          onChange={(event) => onChange({ ...address, state: event.target.value })}
          className={inputClass}
          autoComplete={`${kind} address-level1`}
        >
          {!isShipping && <option value="">Select state</option>}
          {states.map(([code, name]) => <option key={code} value={code}>{name}</option>)}
        </select>
      </label>
      <label className={labelClass}>
        ZIP code
        <input
          name={`${kind}-zip`}
          required
          value={address.zipCode}
          onChange={(event) => onChange({ ...address, zipCode: event.target.value })}
          className={inputClass}
          inputMode="numeric"
          maxLength={10}
          pattern={zipCodePattern}
          autoComplete={`${kind} postal-code`}
        />
      </label>
    </fieldset>
  )
}
