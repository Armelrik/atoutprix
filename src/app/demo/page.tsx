import { parseScenario } from "./scenario";
import { Visit } from "@/components/visit";
import { Tour } from "./tour";
export const metadata = {
  title: "Visite guidée",
  robots: { index: false, follow: false },
};
export default async function Demo({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const scenario = parseScenario(await searchParams);
  return (
    <>
      <Visit event="demo" />
      <Tour key={JSON.stringify(scenario)} initial={scenario} />
    </>
  );
}
