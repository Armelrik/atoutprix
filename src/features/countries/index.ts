import { z } from "zod";
export const countrySchema = z.enum(["ML", "SN", "CI", "BF", "BJ"]);
export type CountryCode = z.infer<typeof countrySchema>;
export const countries: { code: CountryCode; name: string; currency: "XOF" }[] =
  [
    { code: "ML", name: "Mali", currency: "XOF" },
    { code: "SN", name: "Sénégal", currency: "XOF" },
    { code: "CI", name: "Côte d’Ivoire", currency: "XOF" },
    { code: "BF", name: "Burkina Faso", currency: "XOF" },
    { code: "BJ", name: "Bénin", currency: "XOF" },
  ];
