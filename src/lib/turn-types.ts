// TMAP automobile routing response, turnType. Codes without an actionable
// meaning keep their documented label without generating a driving event.
const labels: Record<number, string> = {
  0: "휴게소", 1: "도곽 지점", 2: "타일 지점", 3: "고속도로 안내 없음",
  4: "일반도로 안내 없음", 5: "특수 상황 안내 없음", 6: "Y자 우측 안내 없음", 7: "Y자 좌측 안내 없음",
  11: "직진", 12: "좌회전", 13: "우회전", 14: "유턴", 15: "P턴",
  16: "8시 방향 좌회전", 17: "10시 방향 좌회전", 18: "2시 방향 우회전", 19: "4시 방향 우회전",
  43: "오른쪽", 44: "왼쪽", 51: "직진 방향", 52: "왼쪽 차선", 53: "오른쪽 차선",
  71: "첫 번째 출구", 72: "두 번째 출구", 73: "첫 번째 오른쪽 길", 74: "두 번째 오른쪽 길",
  75: "첫 번째 왼쪽 길", 76: "두 번째 왼쪽 길",
  101: "오른쪽 고속도로 입구", 102: "왼쪽 고속도로 입구", 103: "전방 고속도로 입구",
  104: "오른쪽 고속도로 출구", 105: "왼쪽 고속도로 출구", 106: "전방 고속도로 출구",
  111: "오른쪽 도시고속도로 입구", 112: "왼쪽 도시고속도로 입구", 113: "전방 도시고속도로 입구",
  114: "오른쪽 도시고속도로 출구", 115: "왼쪽 도시고속도로 출구", 116: "전방 도시고속도로 출구",
  117: "오른쪽 방향", 118: "왼쪽 방향", 119: "지하차도", 120: "고가도로", 121: "터널",
  122: "교량", 123: "지하차도 옆", 124: "고가도로 옆", 130: "토끼굴 진입",
  150: "졸음쉼터", 151: "휴게소", 182: "왼쪽 도착 안내", 183: "오른쪽 도착 안내",
  184: "경유지", 191: "제한속도", 192: "사고다발", 193: "급커브", 194: "낙석주의",
  200: "출발지", 201: "도착지", 203: "목적지 건너편",
  211: "횡단보도", 212: "좌측 횡단보도", 213: "우측 횡단보도",
  214: "8시 방향 횡단보도", 215: "10시 방향 횡단보도", 216: "2시 방향 횡단보도",
  217: "4시 방향 횡단보도", 218: "엘리베이터", 233: "직진 임시",
};

export type Maneuver = "left" | "right" | "uturn" | "pturn" | "entrance" | "exit" | "branch";

export function classifyTurn(code: number | null) {
  const value = code ?? -1;
  const label = labels[value]
    ?? (value >= 54 && value <= 63 ? `${value - 53}차선` : null)
    ?? (value >= 131 && value <= 142 ? `${value - 130}시 방향` : null)
    ?? (value >= 185 && value <= 189 ? `경유지 ${value - 184}` : null);
  let maneuver: Maneuver | null = null;
  if ([12, 16, 17].includes(value)) maneuver = "left";
  if ([13, 18, 19].includes(value)) maneuver = "right";
  if (value === 14) maneuver = "uturn";
  if (value === 15) maneuver = "pturn";
  if ([101, 102, 103, 111, 112, 113].includes(value)) maneuver = "entrance";
  if ([71, 72, 104, 105, 106, 114, 115, 116].includes(value)) maneuver = "exit";
  if ([73, 74, 75, 76].includes(value)) maneuver = "branch";
  const verification = label ? "documented" as const : "unconfirmed" as const;
  return { label, maneuver, verification };
}
