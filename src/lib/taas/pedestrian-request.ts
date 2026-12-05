import { URL } from "node:url";

type PedestrianAccidentQuery = {
  searchYearCd: string;
  siDo: string;
  guGun: string;
  numOfRows?: number;
  pageNo?: number;
};

export function createPedestrianAccidentRequest(
  query: PedestrianAccidentQuery,
  koroadAuthKey: string,
): Request {
  if (!koroadAuthKey.trim()) {
    throw new Error("A KOROAD Open API credential is required.");
  }

  const url = new URL("https://opendata.koroad.or.kr/data/rest/frequentzone/pedstrians");
  url.searchParams.set("authKey", koroadAuthKey);
  url.searchParams.set("searchYearCd", query.searchYearCd);
  url.searchParams.set("siDo", query.siDo);
  url.searchParams.set("guGun", query.guGun);
  url.searchParams.set("type", "json");

  if (query.numOfRows !== undefined) {
    url.searchParams.set("numOfRows", String(query.numOfRows));
  }
  if (query.pageNo !== undefined) {
    url.searchParams.set("pageNo", String(query.pageNo));
  }

  return new Request(url, {
    method: "GET",
    redirect: "error",
    cache: "no-store",
  });
}
