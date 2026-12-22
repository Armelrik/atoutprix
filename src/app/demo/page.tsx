import { Visit } from "@/components/visit";
import { Tour } from "./tour";
export const metadata = {
  title: "Visite guidée",
  robots: { index: false, follow: false },
};
export default function Demo() {
  return (
    <>
      <Visit event="demo" />
      <Tour />
    </>
  );
}
