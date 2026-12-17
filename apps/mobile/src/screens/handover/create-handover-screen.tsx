import { useQuery } from "@tanstack/react-query";
import { useLocalSearchParams } from "expo-router";
import { petQueries } from "@/entities/pet";
import { routineQueries } from "@/entities/routine";
import { FullScreenLoading } from "@/features/auth";
import { CreateHandoverFlow } from "@/features/handover";
import { PetNotFound } from "@/screens/pets/pet-not-found";
import { getHttpStatus } from "@pabom/core/api/errors";
import { LoadError } from "@/shared/ui/display";
import { Screen } from "@/shared/ui/screen";
import { TopBar } from "@/shared/ui/top-bar";

/** SCR-T01 인계 카드 만들기 */
export function CreateHandoverScreen() {
  const { petId } = useLocalSearchParams<{ petId: string }>();
  const pet = useQuery(petQueries.detail(petId));
  const routines = useQuery(routineQueries.list(petId));

  if (getHttpStatus(pet.error) === 404) return <PetNotFound />;
  if (pet.data && routines.data) {
    return (
      <CreateHandoverFlow pet={pet.data.pet} routines={routines.data.filter((r) => r.enabled)} />
    );
  }
  const failed = pet.isError ? pet : routines.isError ? routines : null;
  if (!failed) return <FullScreenLoading />;
  return (
    <Screen>
      <TopBar
        title="인계 카드 만들기"
        fallbackHref={{ pathname: "/pets/[petId]", params: { petId } }}
      />
      <LoadError
        screen="handover_create"
        error={failed.error}
        style={{ flex: 1, justifyContent: "center" }}
        onRetry={() => failed.refetch()}
      />
    </Screen>
  );
}
