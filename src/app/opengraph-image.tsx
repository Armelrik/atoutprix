import { shareImage, shareSize } from "@/lib/share-image";
export const alt = "Atoutprix, le comparateur de prix au Mali";
export const size = shareSize;
export const contentType = "image/png";
export default function Image() {
  return shareImage({
    title: "Comparer les prix au Mali,",
    accent: "taxes et livraison comprises",
    details: "Ordinateurs, téléphones, imprimantes et plus",
  });
}
