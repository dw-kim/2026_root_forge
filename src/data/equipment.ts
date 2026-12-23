import type { Equipment, Line } from './types'

const PREP = '원재료 준비'
const MOLD = '사출 성형'
const POST = '게이트 절단'
const SECOND = '2차 후가공'
const QC = '품질 검사'

/** 각 라인 안에서는 공정 순서대로 적는다. */
export const EQUIPMENT: Equipment[] = [
  // ── 범퍼·외장 트림 ──
  {
    id: 'b-dry', kind: 'dryer', section: 'bumper', name: '원료 예열기', process: PREP, x: -36, dwell: 0,
    summary: '범퍼용 PP 펠릿을 성형하기 좋은 상태로 예열합니다.',
    points: ['PP는 흡습성이 거의 없어 제습 건조를 생략하거나 예열만 진행'],
    specs: [['수지', 'PP+EPDM']],
  },
  {
    id: 'b-mix', kind: 'doser', section: 'bumper', name: '배합·착색기', process: PREP, x: -29, dwell: 0,
    summary: '원재료에 안료와 첨가제를 정밀하게 계량해 섞습니다.',
    points: ['색상 안료(마스터배치)와 UV 안정제를 도징 유닛으로 투입', '섞은 원료는 배관을 통해 사출기 호퍼로 이송'],
  },
  {
    id: 'b-inj', kind: 'injection', section: 'bumper', name: '대형 사출기', process: MOLD, x: -19, dwell: 9, scale: 1.35,
    summary: '녹인 수지를 대형 금형에 고압으로 쏘아 범퍼를 성형합니다.',
    points: ['보압이 부족하면 표면이 패이는 싱크마크 발생', '형체력이 부족하면 금형 틈으로 플래시 발생'],
    specs: [['형체력', '2,500~3,500톤'], ['실린더 온도', '180~300°C'], ['사출 압력', '최대 1,500bar'], ['사이클 타임', '60~90초']],
  },
  {
    id: 'b-gate', kind: 'degate', section: 'bumper', name: '게이트 커팅기', process: POST, x: -8, dwell: 3,
    summary: '수지가 흘러 들어온 게이트와 파팅 라인의 버를 제거합니다.',
    points: ['자동 커팅기나 초음파 커터로 절단', '핫러너 금형을 쓰면 런너 폐기물이 발생하지 않음'],
  },
  {
    id: 'b-plasma', kind: 'plasma', section: 'bumper', name: '화염·플라즈마 처리', process: SECOND, x: 0, dwell: 3,
    summary: '도장 전에 표면을 살짝 태워 페인트 부착력을 높입니다.',
    points: ['PP는 페인트가 잘 붙지 않아 도장 전에 꼭 필요한 단계'],
  },
  {
    id: 'b-paint', kind: 'paintBooth', section: 'bumper', name: '로봇 도장 부스', process: SECOND, x: 8, dwell: 5,
    summary: '도장 로봇이 세 겹의 도료를 차례로 입힙니다.',
    points: ['프라이머 → 베이스 → 클리어 순서로 도장', '크로스컷 시험으로 도장 부착력을 정기 확인'],
  },
  {
    id: 'b-oven', kind: 'oven', section: 'bumper', name: '도장 건조로', process: SECOND, x: 17, dwell: 4,
    summary: '도장된 범퍼의 도막을 말려 굳힙니다.',
    points: ['건조가 고르지 않으면 도막 품질과 부착력이 저하'],
  },
  {
    id: 'b-asm', kind: 'assembly', section: 'bumper', name: '범퍼 조립', process: SECOND, x: 25.5, dwell: 4,
    summary: '도장을 마친 범퍼에 그릴과 센서 홀더를 조립합니다.',
    points: ['부품 누락과 오조립 여부를 확인', '외관 흠집이 생기지 않도록 전용 지그 사용'],
  },
  // ── 실내 트림·에어덕트 ──
  {
    id: 'i-dry', kind: 'dryer', section: 'interior', name: '제습 건조기', process: PREP, x: -36, dwell: 0,
    summary: 'ABS 같은 흡습성 수지의 수분을 제거합니다.',
    points: ['수분이 남으면 은빛 줄무늬(실버 스트릭) 발생', '강도 저하의 원인도 됨'],
    specs: [['건조 온도', '80~120°C'], ['건조 시간', '2~4시간']],
  },
  {
    id: 'i-mix', kind: 'doser', section: 'interior', name: '배합·착색기', process: PREP, x: -29, dwell: 0,
    summary: '실내 색상에 맞춰 안료를 계량하고 원재료와 섞습니다.',
    points: ['분쇄재는 신재와 일정 비율로 섞어 재사용', '안전·외관 중요 부품은 신재만 사용'],
    specs: [['분쇄재 비율', '보통 10~20% 이하']],
  },
  {
    id: 'i-inj', kind: 'injection', section: 'interior', name: '중형 사출기', process: MOLD, x: -19, dwell: 7, scale: 1.12,
    summary: '실내 트림과 에어덕트를 성형합니다.',
    points: ['냉각이 전체 사이클의 50~70%를 차지', '수지가 합쳐지는 곳에 웰드라인이 생기지 않는지 관리'],
    specs: [['실린더 온도', '180~300°C'], ['사출 압력', '최대 1,500bar'], ['사이클 타임', '15~60초']],
  },
  {
    id: 'i-gate', kind: 'degate', section: 'interior', name: '게이트 커팅·디버링', process: POST, x: -8, dwell: 3,
    summary: '런너와 게이트를 자르고 얇게 삐져나온 버를 다듬습니다.',
    points: ['스프루, 런너, 게이트를 절단', '파팅 라인의 플래시를 전용 지그로 제거'],
  },
  {
    id: 'i-vac', kind: 'vacuum', section: 'interior', name: '진공 증착기', process: SECOND, x: 0, dwell: 4,
    summary: '표면에 얇은 금속막을 입혀 크롬 느낌을 냅니다.',
    points: ['무늬가 필요한 부품에는 수전사, 질감 표현에는 엠보싱 적용'],
  },
  {
    id: 'i-mark', kind: 'laserMark', section: 'interior', name: '레이저 각인기', process: SECOND, x: 8, dwell: 3,
    summary: '스위치 아이콘과 문자를 레이저로 새깁니다.',
    points: ['패드 인쇄와 함께 쓰이는 표시 공정', '아이콘 위치와 선명도를 확인'],
  },
  {
    id: 'i-weld', kind: 'welder', section: 'interior', name: '초음파·진동 융착기', process: SECOND, x: 17, dwell: 3.5,
    summary: '여러 사출물을 열과 진동으로 녹여 하나로 붙입니다.',
    points: ['트림 뒷면에 에어덕트를 결합', '접착제나 나사 없이 일체화'],
  },
  // ── 램프 하우징·렌즈 ──
  {
    id: 'l-dry', kind: 'dryer', section: 'lamp', name: '제습 건조기', process: PREP, x: -36, dwell: 0,
    summary: '렌즈와 하우징에 쓰는 PC의 수분을 제거합니다.',
    points: ['PC는 흡습성이 강해 건조 관리가 중요', '수분은 투명 렌즈의 외관 불량으로 직결'],
    specs: [['건조 온도', '80~120°C'], ['건조 시간', '2~4시간']],
  },
  {
    id: 'l-mix', kind: 'doser', section: 'lamp', name: '원료 계량기', process: PREP, x: -29, dwell: 0,
    summary: '하우징과 렌즈에 맞는 원료와 첨가제를 계량합니다.',
    points: ['햇빛에 노출되는 부품에는 UV 안정제 첨가', '투명 렌즈는 이물 혼입 방지가 핵심'],
  },
  {
    id: 'l-inj', kind: 'injection', section: 'lamp', name: '중형 사출기', process: MOLD, x: -19, dwell: 7, scale: 1,
    summary: '램프 하우징을 정밀하게 성형합니다.',
    points: ['뒤틀림(변형)이 있으면 렌즈와 틈이 생겨 기밀 불량으로 이어짐', '금형 온도를 고르게 유지해 변형을 억제'],
    specs: [['수지', 'PC, BMC'], ['사출 압력', '최대 1,500bar'], ['사이클 타임', '15~60초']],
  },
  {
    id: 'l-gate', kind: 'degate', section: 'lamp', name: '게이트 커팅기', process: POST, x: -8, dwell: 3,
    summary: '하우징에 붙은 게이트와 런너를 잘라냅니다.',
    points: ['절단면이 렌즈 접합부에 영향을 주지 않도록 관리'],
  },
  {
    id: 'l-vac', kind: 'vacuum', section: 'lamp', name: '알루미늄 증착기', process: SECOND, x: 0, dwell: 4,
    summary: '하우징 안쪽에 빛을 반사하는 알루미늄 막을 입힙니다.',
    points: ['반사판의 밝기를 결정하는 공정', '진공 챔버 안에서 금속을 얇게 증착'],
  },
  {
    id: 'l-coat', kind: 'coating', section: 'lamp', name: '방담 코팅기', process: SECOND, x: 8, dwell: 3.5,
    summary: '렌즈 안쪽에 김 서림을 막는 코팅을 입힙니다.',
    points: ['온도 차로 생기는 결로가 시야를 가리지 않도록 방지'],
  },
  {
    id: 'l-weld', kind: 'welder', section: 'lamp', name: '렌즈 융착기', process: SECOND, x: 17, dwell: 3.5,
    summary: '투명 렌즈와 하우징을 빈틈없이 녹여 붙입니다.',
    points: ['핫플레이트 또는 레이저 융착 방식 사용', '방수(기밀) 성능을 좌우'],
  },
  {
    id: 'l-leak', kind: 'leakTest', section: 'lamp', name: '리크 테스트기', process: QC, x: 25.5, dwell: 3.5,
    summary: '램프를 물에 넣고 공기를 불어넣어 새는 곳을 찾습니다.',
    points: ['기포가 나오면 융착 불량으로 판정'],
  },
  // ── 전장 커넥터 ──
  {
    id: 'c-dry', kind: 'dryer', section: 'connector', name: '제습 건조기', process: PREP, x: -36, dwell: 0,
    summary: 'PBT와 PA66 펠릿의 수분을 제거합니다.',
    points: ['나일론(PA66)은 공기 중 수분을 특히 잘 흡수', '유리섬유(GF)를 섞어 강성을 보강하기도 함'],
    specs: [['건조 온도', '80~120°C'], ['건조 시간', '2~4시간']],
  },
  {
    id: 'c-term', kind: 'terminalFeeder', section: 'connector', name: '단자 공급기', process: PREP, x: -28.5, dwell: 3,
    summary: '금속 단자를 정렬해 인서트 사출기로 보냅니다.',
    points: ['단자를 금형에 먼저 넣어야 플라스틱과 일체화 가능', '단자 방향과 개수를 확인'],
  },
  {
    id: 'c-inj', kind: 'injection', section: 'connector', name: '인서트 사출기', process: MOLD, x: -19, dwell: 6, scale: 0.8,
    summary: '금속 단자를 넣은 금형에 수지를 쏘아 한 몸으로 만듭니다.',
    points: ['한 번에 여러 개를 찍는 다수 캐비티 금형 사용', '수지가 끝까지 차지 않는 미성형을 주의'],
    specs: [['수지', 'PBT, PA66'], ['형체력', '50~150톤'], ['사이클 타임', '15~60초']],
  },
  {
    id: 'c-gate', kind: 'degate', section: 'connector', name: '런너 제거기', process: POST, x: -8, dwell: 2.5,
    summary: '여러 커넥터를 잇고 있는 런너를 잘라 낱개로 나눕니다.',
    points: ['잘라낸 런너는 분쇄해 일부 재사용'],
  },
  {
    id: 'c-asm', kind: 'assembly', section: 'connector', name: 'CPA·TPA 조립기', process: SECOND, x: 0, dwell: 3.5,
    summary: '커넥터와 단자가 빠지지 않도록 잠금 부품을 끼웁니다.',
    points: ['CPA: 커넥터의 체결 상태를 잠그는 부품', 'TPA: 단자의 위치를 잡아 주는 부품'],
  },
  {
    id: 'c-test', kind: 'pinTest', section: 'connector', name: '통전·핀 검사기', process: QC, x: 8, dwell: 3,
    summary: '전기가 통하는지, 핀이 바르게 꽂혔는지 전수 검사합니다.',
    points: ['카메라로 핀 휨과 오조립을 확인', '모든 제품을 빠짐없이 검사'],
  },
  // ── 공통 검사·출하: 오른쪽에서 왼쪽으로 흐른다 ──
  {
    id: 'vision', kind: 'inspection', section: 'shared', name: '비전 외관 검사', process: QC, x: 24, dwell: 1.8,
    summary: '머신비전 카메라로 모든 제품의 외관을 확인합니다.',
    points: ['웰드라인, 플로우마크, 기포, 변색을 검출', '불량률은 PPM(백만 개당 불량 수)으로 관리'],
  },
  {
    id: 'cmm', kind: 'cmm', section: 'shared', name: '3차원 측정기', process: QC, x: 13, dwell: 0,
    summary: '정해진 주기로 뽑은 제품의 치수를 정밀하게 측정합니다.',
    points: ['조립 홀 위치와 뒤틀림(Warpage)을 측정', '전용 검사 지그(Checking Fixture)도 함께 사용', '샘플링 검사이므로 나머지 제품은 그대로 통과'],
  },
  {
    id: 'rel', kind: 'chamber', section: 'shared', name: '신뢰성 시험실', process: QC, x: 2, dwell: 0,
    summary: '항온항습 챔버와 진동 시험으로 내구성을 정기 검사합니다.',
    points: ['내열·내한 사이클 시험', '진동 시험과 도장 부착력(크로스컷) 시험'],
  },
  {
    id: 'rack', kind: 'racking', section: 'shared', name: '전용 대차 적재', process: '포장·출하', x: -11, dwell: 1.8,
    summary: '흠집이 나지 않도록 칸막이가 있는 전용 대차에 꽂습니다.',
    points: ['부직포·우레탄 칸막이로 제품을 보호', '완성차 라인과 규격을 맞춘 회수용 대차 사용'],
  },
  {
    id: 'ship', kind: 'shipping', section: 'shared', name: '출하장', process: '포장·출하', x: -28, dwell: 0,
    summary: '검사와 적재를 마친 부품을 완성차 공장으로 보냅니다.',
    points: ['성형 조건과 후가공 이력을 제품과 함께 추적', '출하 전 자동창고에 보관'],
  },
  // ── 지원 설비 ──
  {
    id: 'silo', kind: 'silo', section: 'support', name: '원료 사일로', process: PREP, x: -60, z: -24, dwell: 0,
    summary: '플라스틱 펠릿을 수지별로 보관하고 각 라인으로 보냅니다.',
    points: ['수지가 섞이지 않도록 종류별로 분리 보관', '배관을 통해 건조기로 공급'],
  },
  {
    id: 'mold', kind: 'moldRack', section: 'support', name: '금형 보관소', process: MOLD, x: -47, z: -30, dwell: 0,
    summary: '제품별 금형을 보관하고 생산 계획에 맞춰 교체합니다.',
    points: ['사출 횟수(샷 수)를 기준으로 유지보수 시기를 관리', '교체 후에는 온조기로 금형 온도를 맞춤'],
  },
  {
    id: 'crusher', kind: 'crusher', section: 'support', name: '분쇄기', process: PREP, x: -47, z: -10, dwell: 0,
    summary: '잘라낸 런너와 불량품을 갈아 분쇄재로 만듭니다.',
    points: ['신재와 섞어 재사용', '안전·외관 중요 부품에는 사용하지 않음'],
    specs: [['혼합 비율', '보통 10~20% 이하']],
  },
]

export const equipmentById = (id: string) => EQUIPMENT.find((e) => e.id === id)

export const LINES: Line[] = ['bumper', 'interior', 'lamp', 'connector']
export const PRODUCT_NAME: Record<Line, string> = { bumper: '범퍼', interior: '실내 트림', lamp: '램프', connector: '커넥터' }

export const SECTIONS = [
  { id: 'bumper', title: '외장', product: '범퍼·외장 트림' },
  { id: 'interior', title: '내장', product: '실내 트림·에어덕트' },
  { id: 'lamp', title: '램프', product: '하우징·렌즈' },
  { id: 'connector', title: '전장', product: '커넥터' },
  { id: 'shared', title: '검사·출하', product: '네 라인 합류' },
  { id: 'support', title: '지원 설비', product: '원료·금형' },
] as const

/** 사출 성형 6단계. until은 한 사이클(0~1)에서 단계가 끝나는 시점이다. */
export const MOLDING_PHASES = [
  { name: '형폐', until: 0.07, detail: '금형을 닫고 형체력으로 누릅니다.' },
  { name: '가소화·계량', until: 0.17, detail: '스크류가 펠릿을 녹여 앞쪽에 모읍니다.' },
  { name: '사출', until: 0.24, detail: '녹은 수지를 금형 안으로 고압 주입합니다.' },
  { name: '보압', until: 0.36, detail: '수축한 만큼 수지를 더 밀어 넣습니다.' },
  { name: '냉각', until: 0.86, detail: '냉각수로 열을 빼앗아 굳힙니다.' },
  { name: '형개·취출', until: 1, detail: '금형을 열고 로봇이 제품을 꺼냅니다.' },
]
export const moldingPhase = (t: number) => {
  const i = MOLDING_PHASES.findIndex((p) => t < p.until)
  return i < 0 ? MOLDING_PHASES.length - 1 : i
}
