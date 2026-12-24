import { parseScenario } from "./scenario";
import { Visit } from "@/components/visit";
import { Tour } from "./tour";
import { profiles } from "./data";
export const metadata = {
  title: "Visite guidée",
  robots: { index: false, follow: false },
};
export default async function Demo({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const scenario = parseScenario(params);
  const profile = profiles.find((p) => p === params.profil);
  return (
    <>
      <Visit event="demo" />
      <Tour
        key={JSON.stringify([scenario, profile])}
        initial={scenario}
        initialProfile={profile}
      />
    </>
  );
}
