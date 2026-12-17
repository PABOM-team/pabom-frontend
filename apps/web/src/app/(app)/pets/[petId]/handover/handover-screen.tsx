"use client";

import { useQuery } from "@tanstack/react-query";
import { notFound, useParams } from "next/navigation";
import { petQueries } from "@/entities/pet";
import { routineQueries } from "@/entities/routine";
import { FullScreenLoading } from "@/features/auth";
import { CreateHandoverFlow } from "@/features/handover";
import { getHttpStatus } from "@pabom/core/api/errors";
import { LoadError } from "@/shared/ui/display";
import { Screen } from "@/shared/ui/screen";
import { TopBar } from "@/shared/ui/top-bar";

/** SCR-T01 인계 카드 만들기 */
export function HandoverScreen() {
  const { petId } = useParams<{ petId: string }>();
  const pet = useQuery(petQueries.detail(petId));
  const routines = useQuery(routineQueries.list(petId));

  if (getHttpStatus(pet.error) === 404) notFound();
  if (pet.data && routines.data) {
    return (
      <CreateHandoverFlow pet={pet.data.pet} routines={routines.data.filter((r) => r.enabled)} />
    );
  }
  const failed = pet.isError ? pet : routines.isError ? routines : null;
  if (!failed) return <FullScreenLoading />;
  return (
    <Screen>
      <TopBar title="인계 카드 만들기" fallbackHref={`/pets/${petId}`} />
      <LoadError screen="handover_create" error={failed.error} onRetry={() => failed.refetch()} />
    </Screen>
  );
}
