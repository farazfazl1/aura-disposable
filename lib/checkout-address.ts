import { z } from "zod"

export const usStates = [
  ["AL", "Alabama"],
  ["AK", "Alaska"],
  ["AZ", "Arizona"],
  ["AR", "Arkansas"],
  ["CA", "California"],
  ["CO", "Colorado"],
  ["CT", "Connecticut"],
  ["DE", "Delaware"],
  ["DC", "District of Columbia"],
  ["FL", "Florida"],
  ["GA", "Georgia"],
  ["HI", "Hawaii"],
  ["ID", "Idaho"],
  ["IL", "Illinois"],
  ["IN", "Indiana"],
  ["IA", "Iowa"],
  ["KS", "Kansas"],
  ["KY", "Kentucky"],
  ["LA", "Louisiana"],
  ["ME", "Maine"],
  ["MD", "Maryland"],
  ["MA", "Massachusetts"],
  ["MI", "Michigan"],
  ["MN", "Minnesota"],
  ["MS", "Mississippi"],
  ["MO", "Missouri"],
  ["MT", "Montana"],
  ["NE", "Nebraska"],
  ["NV", "Nevada"],
  ["NH", "New Hampshire"],
  ["NJ", "New Jersey"],
  ["NM", "New Mexico"],
  ["NY", "New York"],
  ["NC", "North Carolina"],
  ["ND", "North Dakota"],
  ["OH", "Ohio"],
  ["OK", "Oklahoma"],
  ["OR", "Oregon"],
  ["PA", "Pennsylvania"],
  ["RI", "Rhode Island"],
  ["SC", "South Carolina"],
  ["SD", "South Dakota"],
  ["TN", "Tennessee"],
  ["TX", "Texas"],
  ["UT", "Utah"],
  ["VT", "Vermont"],
  ["VA", "Virginia"],
  ["WA", "Washington"],
  ["WV", "West Virginia"],
  ["WI", "Wisconsin"],
  ["WY", "Wyoming"],
] as const

export const streetMaxLength = 100
export const cityMaxLength = 50
export const zipCodePattern = "[0-9]{5}(-[0-9]{4})?"
export const zipCodeSchema = z.string().trim().regex(new RegExp(`^${zipCodePattern}$`))

export const checkoutAddressSchema = z.object({
  street: z.string().trim().min(1).max(streetMaxLength),
  city: z.string().trim().min(1).max(cityMaxLength),
  state: z.string().trim().toUpperCase().refine((state) => usStates.some(([code]) => code === state)),
  zipCode: zipCodeSchema,
})

export const deliveryAddressSchema = checkoutAddressSchema.refine(({ state }) => state === "CA")

export type CheckoutAddress = z.infer<typeof checkoutAddressSchema>

export function formatCheckoutAddress({ street, city, state, zipCode }: CheckoutAddress) {
  return `${street}, ${city}, ${state} ${zipCode}`
}
