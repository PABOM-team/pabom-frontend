import { redirect } from "next/navigation";
import { utmQuery } from "@/shared/lib/utm";

// 로그인 안 했으면 RequireAuth가 첫 화면(/welcome)으로 보낸다.
// 광고·SNS 링크는 대부분 이 주소로 들어오니 어디서 왔는지(UTM)를 잃지 않게 넘긴다
export default async function RootPage({ searchParams }: PageProps<"/">) {
  redirect(`/home${utmQuery(await searchParams)}`);
}
