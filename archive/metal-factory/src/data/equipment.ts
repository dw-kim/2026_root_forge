import type { Equipment, Line } from './types'

/** 각 라인 안에서는 제품이 지나가는 순서대로 적는다. */
export const EQUIPMENT: Equipment[] = [
  // ── 사형 주조 ──
  {
    id: 'pattern', kind: 'patternShop', section: 'sand', name: '목형 준비', process: '사형 주조', x: -27, dwell: 3,
    summary: '제품과 같은 모양의 목형을 만들어 주형 제작을 준비합니다.',
    points: ['목형의 형상이 주조품의 형상을 결정', '응고 수축과 가공 여유를 고려해 치수를 설계'],
  },
  {
    id: 'mold', kind: 'moldingMachine', section: 'sand', name: '주형 조형기', process: '사형 주조', x: -18, dwell: 4,
    summary: '목형 둘레에 모래를 다져 쇳물을 부을 거푸집을 만듭니다.',
    points: ['모래 주형은 대형 부품과 소량 다품종 생산에 적합', '목형을 빼낸 빈 공간이 제품 형상이 됨'],
  },
  {
    id: 'pour', kind: 'pouring', section: 'sand', name: '용해·주입 설비', process: '사형 주조', x: -9, dwell: 4,
    summary: '금속을 녹여 만든 쇳물을 모래 주형에 붓습니다.',
    points: ['용해로에서 녹인 쇳물을 래들로 옮겨 주입', '주입 온도와 속도가 기공 같은 결함에 영향'],
  },
  {
    id: 'sandcool', kind: 'coolingTunnel', section: 'sand', name: '주형 냉각 구간', process: '사형 주조', x: 0, dwell: 4,
    summary: '주형 안의 쇳물을 식혀 고체로 굳힙니다.',
    points: ['냉각 중 기포(기공)가 생기지 않도록 관리', '실제로는 부품 크기에 따라 오래 걸리는 단계'],
  },
  {
    id: 'shakeout', kind: 'shakeout', section: 'sand', name: '탈사기', process: '사형 주조', x: 9, dwell: 3.5,
    summary: '진동으로 모래 주형을 부수고 주조품을 꺼냅니다.',
    points: ['주형은 한 번 쓰고 부수며 모래는 회수해 재사용', '분진이 많아 집진 설비가 필요'],
  },
  {
    id: 'fettle', kind: 'grinder', section: 'sand', name: '후처리기', process: '사형 주조', x: 18, dwell: 3.5,
    summary: '쇳물이 드나든 자리와 버(burr)를 제거하고 표면을 다듬습니다.',
    points: ['불필요한 부분을 잘라내고 연마', '이후 공통 라인으로 합류'],
  },
  // ── 다이캐스팅 ──
  {
    id: 'melt', kind: 'meltFurnace', section: 'cast', name: '용해로', process: '다이캐스팅', x: -27, dwell: 4,
    summary: '금속을 높은 열로 녹여 액체 상태의 용탕으로 만듭니다.',
    points: ['고체 원료를 용융 금속으로 전환', '녹인 금속은 도가니에 담아 다음 설비로 이송'],
  },
  {
    id: 'degas', kind: 'degasser', section: 'cast', name: '탈가스 처리기', process: '다이캐스팅', x: -18, dwell: 3.5,
    summary: '용탕에 녹아 있는 가스를 빼내 기공 결함을 줄입니다.',
    points: ['회전체로 불활성 가스를 불어 넣는 방식이 대표적', '표면에 뜬 불순물도 함께 제거'],
  },
  {
    id: 'cast', kind: 'dieCasting', section: 'cast', name: '다이캐스팅기', process: '다이캐스팅', x: -9, dwell: 4,
    summary: '정밀한 금속 틀에 용탕을 고압으로 빠르게 밀어 넣어 굳힙니다.',
    points: ['치수 정밀도가 높고 대량 생산에 유리', '복잡한 내부 구조와 곡면을 한 번에 성형'],
  },
  {
    id: 'diecool', kind: 'coolingTunnel', section: 'cast', name: '냉각 컨베이어', process: '다이캐스팅', x: 0, dwell: 3.5,
    summary: '금형에서 꺼낸 주조품을 고르게 식힙니다.',
    points: ['급격한 온도 차로 생기는 변형을 억제', '로봇이 고온의 주조품 취출을 담당'],
  },
  {
    id: 'gatetrim', kind: 'trimPress', section: 'cast', name: '게이트 트리밍', process: '다이캐스팅', x: 9, dwell: 2.5,
    summary: '용탕이 들어온 통로(게이트)와 얇은 테두리를 잘라냅니다.',
    points: ['프레스로 한 번에 절단', '잘라낸 금속은 다시 녹여 사용'],
  },
  {
    id: 'deburr', kind: 'grinder', section: 'cast', name: '디버링기', process: '다이캐스팅', x: 18, dwell: 3.5,
    summary: '모서리에 남은 버(burr)를 제거하고 표면을 다듬습니다.',
    points: ['버가 남으면 조립 불량과 부상의 원인', '이후 공통 라인으로 합류'],
  },
  // ── 단조 ──
  {
    id: 'saw', kind: 'saw', section: 'forge', name: '소재 절단기', process: '단조', x: -27, dwell: 3,
    summary: '긴 환봉을 제품 한 개 분량으로 자릅니다.',
    points: ['절단 중량이 단조품의 품질과 재료 손실을 좌우', '강괴나 환봉을 소재로 사용'],
  },
  {
    id: 'billet', kind: 'billetFurnace', section: 'forge', name: '가열로', process: '단조', x: -18, dwell: 4,
    summary: '절단한 환봉을 재결정 온도 이상으로 가열합니다.',
    points: ['변형 저항을 낮춰 큰 변형이 가능한 상태로 준비', '열간 단조에만 필요한 단계'],
  },
  {
    id: 'preform', kind: 'preformPress', section: 'forge', name: '예비 성형 프레스', process: '단조', x: -9, dwell: 3,
    summary: '본 단조 전에 소재의 부피를 제품 모양에 맞게 나눕니다.',
    points: ['본 단조에서 금형이 고르게 채워지도록 준비', '금형 마모와 재료 손실을 줄이는 효과'],
  },
  {
    id: 'press', kind: 'forgePress', section: 'forge', name: '단조 프레스', process: '단조', x: 0, dwell: 3.5,
    summary: '달궈진 소재를 강한 압력으로 눌러 원하는 형상으로 만듭니다.',
    points: ['결정립이 형상을 따라 이어지는 단류선 형성', '인장강도와 피로강도가 매우 우수', '금형 마모가 심해 주기적인 관리 필요'],
  },
  {
    id: 'trim', kind: 'trimPress', section: 'forge', name: '트리밍 프레스', process: '단조', x: 9, dwell: 2.5,
    summary: '단조 과정에서 밀려 나온 테두리(플래시)를 잘라냅니다.',
    points: ['본 단조 직후 불필요한 테두리 제거', '이후 공통 라인으로 합류'],
  },
  // ── 공통 라인: 오른쪽에서 왼쪽으로 흐른다 ──
  {
    id: 'heat', kind: 'heatTreat', section: 'shared', name: '열처리로', process: '열처리', x: 28, dwell: 3.5,
    summary: '가열과 냉각을 제어해 금속 조직과 기계적 성질을 조정합니다.',
    points: ['세 라인이 합류한 뒤 만나는 첫 설비', '정밀가공 전에 강도와 조직을 안정화'],
  },
  {
    id: 'blast', kind: 'shotBlast', section: 'shared', name: '쇼트블라스트', process: '표면 처리', x: 20, dwell: 3,
    summary: '작은 금속 알갱이를 고속으로 쏘아 표면의 스케일을 제거합니다.',
    points: ['가열 과정에서 생긴 산화 스케일 제거', '밀폐된 챔버와 집진기로 분진을 차단'],
  },
  {
    id: 'rough', kind: 'cnc', section: 'shared', name: 'CNC 황삭', process: '정밀가공', x: 12, dwell: 4,
    summary: '소재를 지그에 고정하고 큰 여유분을 빠르게 깎아냅니다.',
    points: ['치수보다 가공 속도를 우선하는 거친 가공', '정삭에서 깎을 여유를 남겨 둠'],
  },
  {
    id: 'finish', kind: 'cnc', section: 'shared', name: 'CNC 정삭', process: '정밀가공', x: 4, dwell: 4,
    summary: '체결부와 핵심 치수를 최종 형상으로 깎아 완성합니다.',
    points: ['마이크로미터(μm) 단위의 치수 정밀도', '가공 시간이 길어 라인의 병목이 되기 쉬움'],
  },
  {
    id: 'grind', kind: 'grinder', section: 'shared', name: '연삭기', process: '정밀가공', x: -4, dwell: 3.5,
    summary: '고속으로 회전하는 숫돌로 표면을 매끄럽게 마무리합니다.',
    points: ['절삭 가공보다 고운 표면 조도를 확보', '단단한 난삭재와 초경합금 가공에도 사용'],
  },
  {
    id: 'inspect', kind: 'inspection', section: 'shared', name: '비전 검사기', process: '검사', x: -12, dwell: 2.5,
    summary: '비전 카메라와 레이저 스캐너로 라인 안에서 외관을 확인합니다.',
    points: ['라인 안에서 전 제품을 검사', '불량품을 실시간으로 선별해 불량률(PPM) 관리'],
  },
  {
    id: 'cmm', kind: 'cmm', section: 'shared', name: '3차원 측정기', process: '검사', x: -20, dwell: 3.5,
    summary: '정밀 측정 장치로 제품의 입체 치수를 측정합니다.',
    points: ['도면의 치수 공차를 만족하는지 확인', '측정값을 가공 조건 보정에 활용'],
  },
  {
    id: 'ship', kind: 'shipping', section: 'shared', name: '출하장', process: '출하', x: -30, dwell: 0,
    summary: '검사를 마친 제품을 모아 자동창고에 보관하고 출하합니다.',
    points: ['사형 주조품: 펌프 하우징', '다이캐스팅품: 엔진 블록', '단조품: 크랭크샤프트'],
  },
]

export const equipmentById = (id: string) => EQUIPMENT.find((e) => e.id === id)

export const LINES: Line[] = ['sand', 'cast', 'forge']
export const PRODUCT_NAME: Record<Line, string> = { sand: '펌프 하우징', cast: '엔진 블록', forge: '크랭크샤프트' }

export const SECTIONS = [
  { id: 'sand', title: '사형 주조', product: PRODUCT_NAME.sand },
  { id: 'cast', title: '다이캐스팅', product: PRODUCT_NAME.cast },
  { id: 'forge', title: '단조', product: PRODUCT_NAME.forge },
  { id: 'shared', title: '공통 라인', product: '세 라인 합류' },
] as const
