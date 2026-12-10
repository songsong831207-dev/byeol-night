// 별 데이터 (프로토타입): 겨울 밤 + 주극 별자리의 실제 J2000 좌표와 실제 겉보기 등급.
// ra: 시(h), dec: 도(°), mag: 실제 등급, bv: 색지수(별빛 색).
// 손으로 만든 12개 별자리 + 공개 별 목록(d3-celestial, BSD-3)에서 뽑은 76개 = 88개. 별 위치·등급은 실제 목록에 맞춤.

import { STARS88, CONS88 } from './sky88.js';
import { CATALOG } from './catalog.js';

const hms = (h, m, s = 0) => h + m / 60 + s / 3600;
const dms = (d, m, s = 0) => Math.sign(d || 1) * (Math.abs(d) + m / 60 + s / 3600);
const neg = (d, m, s = 0) => -(d + m / 60 + s / 3600);

export const STARS = {
  // 작은곰자리
  Polaris: { ko: '북극성', ra: hms(2, 31, 49), dec: dms(89, 15, 51), mag: 1.98, bv: 0.6 },
  dUMi: { ra: hms(17, 32, 13), dec: dms(86, 35), mag: 4.36, bv: 0.02 },
  eUMi: { ra: hms(16, 45, 58), dec: dms(82, 2), mag: 4.21, bv: 0.89 },
  zUMi: { ra: hms(15, 44, 4), dec: dms(77, 48), mag: 4.32, bv: 0.04 },
  Kochab: { ko: '코카브', ra: hms(14, 50, 42), dec: dms(74, 9, 20), mag: 2.08, bv: 1.47 },
  Pherkad: { ra: hms(15, 20, 44), dec: dms(71, 50), mag: 3.05, bv: 0.06 },
  hUMi: { ra: hms(16, 17, 30), dec: dms(75, 45), mag: 4.95, bv: 0.37 },
  // 큰곰자리
  Dubhe: { ko: '두베', ra: hms(11, 3, 44), dec: dms(61, 45), mag: 1.79, bv: 1.07 },
  Merak: { ra: hms(11, 1, 50), dec: dms(56, 23), mag: 2.37, bv: -0.02 },
  Phecda: { ra: hms(11, 53, 50), dec: dms(53, 42), mag: 2.44, bv: 0.0 },
  Megrez: { ra: hms(12, 15, 26), dec: dms(57, 2), mag: 3.31, bv: 0.08 },
  Alioth: { ra: hms(12, 54, 2), dec: dms(55, 58), mag: 1.77, bv: -0.02 },
  Mizar: { ra: hms(13, 23, 56), dec: dms(54, 55), mag: 2.27, bv: 0.02 },
  Alkaid: { ra: hms(13, 47, 32), dec: dms(49, 19), mag: 1.86, bv: -0.19 },
  h23UMa: { ra: hms(9, 31, 32), dec: dms(63, 4), mag: 3.67, bv: 0.33 },
  oUMa: { ra: hms(8, 30, 16), dec: dms(60, 43), mag: 3.36, bv: 0.85 },
  uUMa: { ra: hms(9, 50, 59), dec: dms(59, 2), mag: 3.8, bv: 0.29 },
  thUMa: { ra: hms(9, 32, 51), dec: dms(51, 41), mag: 3.17, bv: 0.46 },
  iUMa: { ra: hms(8, 59, 13), dec: dms(48, 2), mag: 3.14, bv: 0.19 },
  kUMa: { ra: hms(9, 3, 38), dec: dms(47, 9), mag: 3.6, bv: 0.0 },
  chiUMa: { ra: hms(11, 46, 3), dec: dms(47, 47), mag: 3.71, bv: 1.18 },
  psiUMa: { ra: hms(11, 9, 40), dec: dms(44, 30), mag: 3.0, bv: 1.14 },
  muUMa: { ra: hms(10, 22, 20), dec: dms(41, 30), mag: 3.06, bv: 1.59 },
  lamUMa: { ra: hms(10, 17, 6), dec: dms(42, 55), mag: 3.45, bv: 0.03 },
  nuUMa: { ra: hms(11, 18, 29), dec: dms(33, 6), mag: 3.48, bv: 1.4 },
  xiUMa: { ra: hms(11, 18, 11), dec: dms(31, 32), mag: 3.79, bv: 0.59 },
  // 카시오페이아자리
  Caph: { ra: hms(0, 9, 11), dec: dms(59, 9), mag: 2.27, bv: 0.34 },
  Schedar: { ko: '셰다르', ra: hms(0, 40, 30), dec: dms(56, 32), mag: 2.24, bv: 1.17 },
  gCas: { ra: hms(0, 56, 43), dec: dms(60, 43), mag: 2.15, bv: -0.15 },
  Ruchbah: { ra: hms(1, 25, 49), dec: dms(60, 14), mag: 2.68, bv: 0.13 },
  Segin: { ra: hms(1, 54, 24), dec: dms(63, 40), mag: 3.37, bv: -0.15 },
  // 오리온자리
  Betelgeuse: { ko: '베텔게우스', ra: hms(5, 55, 10), dec: dms(7, 24), mag: 0.5, bv: 1.85 },
  Bellatrix: { ko: '벨라트릭스', ra: hms(5, 25, 8), dec: dms(6, 21), mag: 1.64, bv: -0.22 },
  Mintaka: { ra: hms(5, 32, 0), dec: neg(0, 18), mag: 2.23, bv: -0.22 },
  Alnilam: { ra: hms(5, 36, 13), dec: neg(1, 12), mag: 1.69, bv: -0.18 },
  Alnitak: { ra: hms(5, 40, 46), dec: neg(1, 57), mag: 1.77, bv: -0.21 },
  Saiph: { ra: hms(5, 47, 45), dec: neg(9, 40), mag: 2.06, bv: -0.17 },
  Rigel: { ko: '리겔', ra: hms(5, 14, 32), dec: neg(8, 12), mag: 0.13, bv: -0.03 },
  Meissa: { ra: hms(5, 35, 8), dec: dms(9, 56), mag: 3.39, bv: -0.18 },
  pi3Ori: { ra: hms(4, 49, 50), dec: dms(6, 58), mag: 3.19, bv: 0.45 },
  pi2Ori: { ra: hms(4, 50, 37), dec: dms(8, 54), mag: 4.35, bv: 0.01 },
  pi4Ori: { ra: hms(4, 51, 12), dec: dms(5, 36), mag: 3.69, bv: -0.17 },
  muOri: { ra: hms(6, 2, 23), dec: dms(9, 39), mag: 4.12, bv: 0.16 },
  xiOri: { ra: hms(6, 11, 56), dec: dms(14, 12), mag: 4.48, bv: -0.18 },
  chi1Ori: { ra: hms(5, 54, 23), dec: dms(20, 17), mag: 4.39, bv: 0.59 },
  // 큰개자리
  Sirius: { ko: '시리우스', ra: hms(6, 45, 9), dec: neg(16, 43), mag: -1.46, bv: 0.0 },
  Mirzam: { ra: hms(6, 22, 42), dec: neg(17, 57), mag: 1.98, bv: -0.24 },
  gCMa: { ra: hms(7, 3, 45), dec: neg(15, 38), mag: 4.12, bv: -0.12 },
  iCMa: { ra: hms(6, 56, 8), dec: neg(17, 3), mag: 4.37, bv: -0.07 },
  o2CMa: { ra: hms(7, 3, 1), dec: neg(23, 50), mag: 3.02, bv: -0.08 },
  Wezen: { ra: hms(7, 8, 23), dec: neg(26, 24), mag: 1.83, bv: 0.68 },
  Adhara: { ra: hms(6, 58, 38), dec: neg(28, 58), mag: 1.5, bv: -0.21 },
  Aludra: { ra: hms(7, 24, 6), dec: neg(29, 18), mag: 2.45, bv: -0.08 },
  Furud: { ra: hms(6, 20, 19), dec: neg(30, 4), mag: 3.02, bv: -0.19 },
  // 작은개자리
  Procyon: { ko: '프로키온', ra: hms(7, 39, 18), dec: dms(5, 13), mag: 0.34, bv: 0.42 },
  Gomeisa: { ra: hms(7, 27, 9), dec: dms(8, 17), mag: 2.89, bv: -0.09 },
  // 황소자리
  Aldebaran: { ko: '알데바란', ra: hms(4, 35, 55), dec: dms(16, 31), mag: 0.85, bv: 1.54 },
  Elnath: { ra: hms(5, 26, 18), dec: dms(28, 36), mag: 1.65, bv: -0.13 },
  zTau: { ra: hms(5, 37, 39), dec: dms(21, 9), mag: 3.0, bv: -0.19 },
  th2Tau: { ra: hms(4, 28, 40), dec: dms(15, 52), mag: 3.4, bv: 0.18 },
  gTau: { ra: hms(4, 19, 48), dec: dms(15, 38), mag: 3.65, bv: 0.99 },
  d1Tau: { ra: hms(4, 22, 56), dec: dms(17, 33), mag: 3.76, bv: 0.98 },
  eTau: { ra: hms(4, 28, 37), dec: dms(19, 11), mag: 3.53, bv: 1.01 },
  lamTau: { ra: hms(4, 0, 41), dec: dms(12, 29), mag: 3.47, bv: -0.12 },
  Alcyone: { ko: '알키오네', ra: hms(3, 47, 29), dec: dms(24, 6), mag: 2.87, bv: -0.09 },
  oTau: { ra: hms(3, 24, 49), dec: dms(9, 2), mag: 3.6, bv: 0.89 },
  xiTau: { ra: hms(3, 27, 10), dec: dms(9, 44), mag: 3.7, bv: -0.09 },
  // 쌍둥이자리
  Castor: { ko: '카스토르', ra: hms(7, 34, 36), dec: dms(31, 53), mag: 1.58, bv: 0.03 },
  Pollux: { ko: '폴룩스', ra: hms(7, 45, 19), dec: dms(28, 2), mag: 1.14, bv: 1.0 },
  Alhena: { ra: hms(6, 37, 43), dec: dms(16, 24), mag: 1.93, bv: 0.0 },
  muGem: { ra: hms(6, 22, 58), dec: dms(22, 31), mag: 2.88, bv: 1.64 },
  etaGem: { ra: hms(6, 14, 53), dec: dms(22, 30), mag: 3.3, bv: 1.6 },
  epsGem: { ra: hms(6, 43, 56), dec: dms(25, 8), mag: 2.98, bv: 1.4 },
  delGem: { ra: hms(7, 20, 7), dec: dms(21, 59), mag: 3.53, bv: 0.34 },
  zetGem: { ra: hms(7, 4, 6), dec: dms(20, 34), mag: 3.9, bv: 0.79 },
  kapGem: { ra: hms(7, 44, 27), dec: dms(24, 24), mag: 3.57, bv: 0.93 },
  lamGem: { ra: hms(7, 18, 6), dec: dms(16, 32), mag: 3.58, bv: 0.11 },
  xiGem: { ra: hms(6, 45, 17), dec: dms(12, 54), mag: 3.36, bv: 0.43 },
  tauGem: { ra: hms(7, 11, 8), dec: dms(30, 15), mag: 4.41, bv: 1.26 },
  thGem: { ra: hms(6, 52, 47), dec: dms(33, 58), mag: 3.6, bv: 0.1 },
  iotGem: { ra: hms(7, 25, 44), dec: dms(27, 48), mag: 3.79, bv: 1.03 },
  // 토끼자리
  Arneb: { ra: hms(5, 32, 44), dec: neg(17, 49), mag: 2.58, bv: 0.21 },
  Nihal: { ra: hms(5, 28, 15), dec: neg(20, 46), mag: 2.84, bv: 0.82 },
  epsLep: { ra: hms(5, 5, 28), dec: neg(22, 22), mag: 3.19, bv: 1.46 },
  muLep: { ra: hms(5, 12, 56), dec: neg(16, 12), mag: 3.29, bv: -0.11 },
  gamLep: { ra: hms(5, 44, 28), dec: neg(22, 27), mag: 3.6, bv: 0.47 },
  delLep: { ra: hms(5, 51, 19), dec: neg(20, 53), mag: 3.81, bv: 0.99 },
  zetLep: { ra: hms(5, 46, 57), dec: neg(14, 49), mag: 3.55, bv: 0.1 },
  etaLep: { ra: hms(5, 56, 24), dec: neg(14, 10), mag: 3.71, bv: 0.33 },
  kapLep: { ra: hms(5, 13, 14), dec: neg(12, 56), mag: 4.36, bv: -0.1 },
  // 페르세우스자리
  Mirfak: { ko: '미르팍', ra: hms(3, 24, 19), dec: dms(49, 51, 40), mag: 1.79, bv: 0.48 },
  Algol: { ko: '알골', ra: hms(3, 8, 10), dec: dms(40, 57, 20), mag: 2.12, bv: -0.05 },
  gPer: { ra: hms(3, 4, 48), dec: dms(53, 30, 23), mag: 2.93, bv: 0.7 },
  dPer: { ra: hms(3, 42, 55), dec: dms(47, 47, 15), mag: 3.01, bv: -0.13 },
  ePer: { ra: hms(3, 57, 51), dec: dms(40, 0, 37), mag: 2.89, bv: -0.18 },
  zPer: { ra: hms(3, 54, 8), dec: dms(31, 53, 1), mag: 2.85, bv: 0.12 },
  etaPer: { ra: hms(2, 50, 42), dec: dms(55, 53, 44), mag: 3.76, bv: 1.68 },
  rhoPer: { ra: hms(3, 5, 11), dec: dms(38, 50, 25), mag: 3.39, bv: 1.65 },
  nuPer: { ra: hms(3, 45, 11), dec: dms(42, 34, 43), mag: 3.77, bv: 0.42 },
  kapPer: { ra: hms(3, 9, 30), dec: dms(44, 51, 27), mag: 3.8, bv: 0.98 },
  // 마차부자리
  Capella: { ko: '카펠라', ra: hms(5, 16, 41), dec: dms(45, 59, 53), mag: 0.08, bv: 0.8 },
  Menkalinan: { ra: hms(5, 59, 32), dec: dms(44, 56, 51), mag: 1.9, bv: 0.08 },
  thAur: { ra: hms(5, 59, 43), dec: dms(37, 12, 45), mag: 2.65, bv: -0.08 },
  iAur: { ra: hms(4, 57, 0), dec: dms(33, 9, 58), mag: 2.69, bv: 1.53 },
  eAur: { ra: hms(5, 1, 58), dec: dms(43, 49, 24), mag: 2.99, bv: 0.54 },
  zAur: { ra: hms(5, 2, 29), dec: dms(41, 4, 33), mag: 3.75, bv: 1.22 },
  etaAur: { ra: hms(5, 6, 31), dec: dms(41, 14, 4), mag: 3.17, bv: -0.18 },
  // 케페우스자리
  Alderamin: { ra: hms(21, 18, 35), dec: dms(62, 35, 8), mag: 2.45, bv: 0.22 },
  Alfirk: { ra: hms(21, 28, 39), dec: dms(70, 33, 39), mag: 3.23, bv: -0.22 },
  Errai: { ra: hms(23, 39, 21), dec: dms(77, 37, 57), mag: 3.21, bv: 1.03 },
  iCep: { ra: hms(22, 49, 41), dec: dms(66, 12, 2), mag: 3.52, bv: 1.05 },
  zCep: { ra: hms(22, 10, 51), dec: dms(58, 12, 5), mag: 3.35, bv: 1.57 },
  eCep: { ra: hms(22, 15, 2), dec: dms(57, 2, 37), mag: 4.19, bv: 0.28 },
  dCep: { ra: hms(22, 29, 10), dec: dms(58, 24, 55), mag: 4.07, bv: 0.6 },
};

// kind: beast(싸우는 신수), hero(인물), support(지원)
// body: 몸 종류, size: 기본 키(m), stats: 체력·공격 배율, speed, atkInterval, range
export const CONSTELLATIONS = [
  {
    id: 'UMi', ko: '작은곰자리', beastKo: '작은곰', body: 'bear', size: 6.3, facing: 1,
    stars: ['Polaris', 'dUMi', 'eUMi', 'zUMi', 'Kochab', 'Pherkad', 'hUMi'],
    lines: [['Polaris', 'dUMi'], ['dUMi', 'eUMi'], ['eUMi', 'zUMi'], ['zUMi', 'Kochab'], ['Kochab', 'Pherkad'], ['Pherkad', 'hUMi'], ['hUMi', 'zUMi']],
    hp: 1.1, atk: 0.7, speed: 5, atkInterval: 1.3, range: 3.5,
    ability: 'heal', abilityKo: '곁의 신수를 천천히 회복',
  },
  {
    id: 'UMa', ko: '큰곰자리', beastKo: '큰곰', body: 'bear', size: 9.3, facing: 1, bulk: 1.25,
    stars: ['Dubhe', 'Merak', 'Phecda', 'Megrez', 'Alioth', 'Mizar', 'Alkaid', 'h23UMa', 'oUMa', 'uUMa', 'thUMa', 'iUMa', 'kUMa', 'chiUMa', 'psiUMa', 'muUMa', 'lamUMa', 'nuUMa', 'xiUMa'],
    lines: [['Alkaid', 'Mizar'], ['Mizar', 'Alioth'], ['Alioth', 'Megrez'], ['Megrez', 'Dubhe'], ['Dubhe', 'Merak'], ['Merak', 'Phecda'], ['Phecda', 'Megrez'],
      ['Dubhe', 'h23UMa'], ['h23UMa', 'oUMa'], ['h23UMa', 'uUMa'], ['uUMa', 'thUMa'], ['thUMa', 'iUMa'], ['thUMa', 'kUMa'],
      ['Phecda', 'chiUMa'], ['chiUMa', 'nuUMa'], ['nuUMa', 'xiUMa'], ['Merak', 'psiUMa'], ['psiUMa', 'muUMa'], ['muUMa', 'lamUMa']],
    hp: 1.6, atk: 1.0, speed: 4.5, atkInterval: 1.6, range: 4.5,
    ability: 'stomp', abilityKo: '앞발 내려찍기로 범위 기절',
  },
  {
    id: 'Cas', ko: '카시오페이아자리', beastKo: '왕비 카시오페이아', body: 'queen', size: 11.25, facing: 1,
    stars: ['Caph', 'Schedar', 'gCas', 'Ruchbah', 'Segin'],
    lines: [['Caph', 'Schedar'], ['Schedar', 'gCas'], ['gCas', 'Ruchbah'], ['Ruchbah', 'Segin']],
    hp: 0.9, atk: 0.5, speed: 3, atkInterval: 1.5, range: 12,
    ability: 'aura', abilityKo: '왕좌의 빛. 곁의 신수 세기 상승',
  },
  {
    id: 'Ori', ko: '오리온자리', beastKo: '사냥꾼 오리온', body: 'hunter', size: 12.75, facing: 1,
    stars: ['Betelgeuse', 'Bellatrix', 'Mintaka', 'Alnilam', 'Alnitak', 'Saiph', 'Rigel', 'Meissa', 'pi3Ori', 'pi2Ori', 'pi4Ori', 'muOri', 'xiOri', 'chi1Ori'],
    lines: [['Betelgeuse', 'Meissa'], ['Meissa', 'Bellatrix'], ['Betelgeuse', 'Alnitak'], ['Bellatrix', 'Mintaka'], ['Mintaka', 'Alnilam'], ['Alnilam', 'Alnitak'],
      ['Alnitak', 'Saiph'], ['Mintaka', 'Rigel'], ['Betelgeuse', 'muOri'], ['muOri', 'xiOri'], ['xiOri', 'chi1Ori'], ['Bellatrix', 'pi3Ori'], ['pi2Ori', 'pi3Ori'], ['pi3Ori', 'pi4Ori']],
    hp: 1.3, atk: 1.3, speed: 5.5, atkInterval: 1.1, range: 6,
    ability: 'cleave', abilityKo: '곤봉 휘두르기로 앞쪽 범위 공격',
  },
  {
    id: 'CMa', ko: '큰개자리', beastKo: '큰 사냥개', body: 'dog', size: 6.6, facing: 1,
    stars: ['Sirius', 'Mirzam', 'gCMa', 'iCMa', 'o2CMa', 'Wezen', 'Adhara', 'Aludra', 'Furud'],
    lines: [['Mirzam', 'Sirius'], ['Sirius', 'iCMa'], ['iCMa', 'gCMa'], ['Sirius', 'o2CMa'], ['o2CMa', 'Wezen'], ['Wezen', 'Adhara'], ['Wezen', 'Aludra'], ['Adhara', 'Furud']],
    hp: 0.9, atk: 1.1, speed: 11, atkInterval: 0.6, range: 3,
    ability: 'fast', abilityKo: '가장 빠른 추격, 물어뜯기',
  },
  {
    id: 'CMi', ko: '작은개자리', beastKo: '작은 사냥개', body: 'dog', size: 4.5, facing: 1, slim: 1.1,
    stars: ['Procyon', 'Gomeisa'],
    lines: [['Procyon', 'Gomeisa']],
    hp: 0.8, atk: 1.0, speed: 10, atkInterval: 0.65, range: 2.6,
    ability: 'pack', abilityKo: '큰 사냥개 곁에서 협공',
  },
  {
    id: 'Tau', ko: '황소자리', beastKo: '황소', body: 'bull', size: 7.5, facing: -1,
    stars: ['Aldebaran', 'Elnath', 'zTau', 'th2Tau', 'gTau', 'd1Tau', 'eTau', 'lamTau', 'Alcyone', 'oTau', 'xiTau'],
    lines: [['zTau', 'Aldebaran'], ['Aldebaran', 'th2Tau'], ['th2Tau', 'gTau'], ['gTau', 'd1Tau'], ['d1Tau', 'eTau'], ['eTau', 'Elnath'], ['gTau', 'lamTau'], ['lamTau', 'oTau'], ['oTau', 'xiTau'], ['eTau', 'Alcyone']],
    hp: 1.4, atk: 1.0, speed: 6, atkInterval: 1.4, range: 4,
    ability: 'charge', abilityKo: '일직선 돌진으로 줄지어 관통',
  },
  {
    id: 'Gem', ko: '쌍둥이자리', beastKo: '카스토르와 폴룩스', body: 'twins', size: 10.8, facing: 1,
    stars: ['Castor', 'Pollux', 'Alhena', 'muGem', 'etaGem', 'epsGem', 'delGem', 'zetGem', 'kapGem', 'lamGem', 'xiGem', 'tauGem', 'thGem', 'iotGem'],
    lines: [['Castor', 'tauGem'], ['tauGem', 'epsGem'], ['epsGem', 'muGem'], ['muGem', 'etaGem'], ['tauGem', 'thGem'], ['Pollux', 'iotGem'], ['iotGem', 'tauGem'],
      ['Pollux', 'kapGem'], ['Pollux', 'delGem'], ['delGem', 'zetGem'], ['zetGem', 'Alhena'], ['delGem', 'lamGem'], ['lamGem', 'xiGem']],
    hp: 1.1, atk: 1.0, speed: 5.5, atkInterval: 1.0, range: 4,
    ability: 'twins', abilityKo: '하나가 쓰러지면 남은 하나가 크게 강해짐',
  },
  {
    id: 'Lep', ko: '토끼자리', beastKo: '토끼', body: 'hare', size: 3.9, facing: -1,
    stars: ['Arneb', 'Nihal', 'epsLep', 'muLep', 'gamLep', 'delLep', 'zetLep', 'etaLep', 'kapLep'],
    lines: [['kapLep', 'muLep'], ['muLep', 'Arneb'], ['Arneb', 'Nihal'], ['Nihal', 'epsLep'], ['muLep', 'epsLep'], ['Arneb', 'zetLep'], ['zetLep', 'etaLep'], ['Nihal', 'gamLep'], ['gamLep', 'delLep']],
    hp: 1.0, atk: 0.5, speed: 12, atkInterval: 1.0, range: 2.5,
    ability: 'decoy', abilityKo: '미끼. 악귀를 끌고 다니며 시선을 뺏음',
  },
  {
    id: 'Per', ko: '페르세우스자리', beastKo: '영웅 페르세우스', body: 'perseus', size: 12, facing: 1,
    stars: ['Mirfak', 'Algol', 'gPer', 'dPer', 'ePer', 'zPer', 'etaPer', 'rhoPer', 'nuPer', 'kapPer'],
    lines: [['etaPer', 'gPer'], ['gPer', 'Mirfak'], ['Mirfak', 'dPer'], ['dPer', 'nuPer'], ['nuPer', 'ePer'], ['ePer', 'zPer'], ['Mirfak', 'kapPer'], ['kapPer', 'Algol'], ['Algol', 'rhoPer']],
    hp: 1.2, atk: 1.1, speed: 5.5, atkInterval: 1.1, range: 5,
    ability: 'gaze', abilityKo: '메두사의 눈. 앞쪽 악귀를 한꺼번에 굳힘',
  },
  {
    id: 'Aur', ko: '마차부자리', beastKo: '마차부', body: 'charioteer', size: 11, facing: 1,
    stars: ['Capella', 'Menkalinan', 'thAur', 'iAur', 'eAur', 'zAur', 'etaAur'],
    lines: [['Capella', 'Menkalinan'], ['Menkalinan', 'thAur'], ['thAur', 'iAur'], ['iAur', 'Capella'], ['Capella', 'eAur'], ['eAur', 'zAur'], ['zAur', 'etaAur'], ['etaAur', 'Capella']],
    hp: 1.0, atk: 0.8, speed: 7, atkInterval: 1.2, range: 4,
    ability: 'haste', abilityKo: '곁의 신수를 빠르게 달리게 함',
  },
  {
    id: 'Cep', ko: '케페우스자리', beastKo: '왕 케페우스', body: 'king', size: 11.5, facing: 1,
    stars: ['Alderamin', 'Alfirk', 'Errai', 'iCep', 'zCep', 'eCep', 'dCep'],
    lines: [['Alderamin', 'Alfirk'], ['Alfirk', 'Errai'], ['Errai', 'iCep'], ['iCep', 'zCep'], ['zCep', 'Alderamin'], ['Alfirk', 'iCep'], ['zCep', 'eCep'], ['eCep', 'dCep']],
    hp: 1.3, atk: 0.8, speed: 3.5, atkInterval: 1.4, range: 10,
    ability: 'royal', abilityKo: '왕비 카시오페이아와 함께면 둘 다 강해짐',
  },
];

export const COMBOS = [
  { id: 'triangle', ko: '겨울의 대삼각형', need: ['Ori', 'CMa', 'CMi'], text: '세 신수 사이에 빛의 삼각 결계' },
  { id: 'royal', ko: '왕과 왕비', need: ['Cas', 'Cep'], text: '두 왕좌의 빛이 겹쳐 곁의 신수가 더 강해짐' },
  { id: 'hunt', ko: '사냥', need: ['Ori', 'CMa', 'Lep'], text: '사냥개들이 토끼를 쫓는 악귀를 집중 공격' },
];

// 등급 표 (기획안 4.2)
export const GRADES = [
  { g: 6, ko: '6등성', light: 1, p: 0.40 },
  { g: 5, ko: '5등성', light: 2.5, p: 0.27 },
  { g: 4, ko: '4등성', light: 6, p: 0.18 },
  { g: 3, ko: '3등성', light: 16, p: 0.10 },
  { g: 2, ko: '2등성', light: 40, p: 0.04 },
  { g: 1, ko: '1등성', light: 100, p: 0.01 },
];
export const lightOf = (g) => GRADES.find((x) => x.g === g).light;

export const RELICS = [
  { id: 'polaris', ko: '북극성의 가호', text: '북극성 근처에 뜨는 별은 최소 4등성' },
  { id: 'comet', ko: '혜성의 꼬리', text: '유성이 두 배로 자주 온다' },
  { id: 'wave', ko: '은하수의 물결', text: '은하수 흔들기 횟수 +1' },
  { id: 'supernova', ko: '초신성', text: '다음에 다시 굴리는 별 하나가 빛 300의 초신성으로 터진다' },
  { id: 'clear', ko: '맑은 하늘', text: '6등성이 더 이상 뜨지 않는다' },
];

// 나머지 76개 별자리 합치기 (손으로 넣은 별과 같은 별이면 그 별을 함께 씀)
{
  const hand = Object.entries(STARS);
  const near = (a, b) => Math.abs(a.dec - b.dec) < 0.08 && Math.abs(((a.ra - b.ra + 36) % 24) - 12) > 12 - 0.08 / 15 / Math.max(0.05, Math.cos((a.dec * Math.PI) / 180));
  const remap = {};
  for (const [id, s] of Object.entries(STARS88)) { const h = hand.find(([, t]) => near(s, t)); if (h) { remap[id] = h[0]; delete STARS88[id]; } }
  for (const c of CONS88) {
    c.stars = [...new Set(c.stars.map((x) => remap[x] || x))];
    c.lines = c.lines.map(([a, b]) => [remap[a] || a, remap[b] || b]).filter(([a, b]) => a !== b);
  }
}
Object.assign(STARS, STARS88);
const BODY_OF = { Peg: 'pegasus', Mon: 'unicorn', Cyg: 'swan', Pav: 'peacock', Dra: 'dragon', Psc: 'twinfish', Dor: 'swordfish', Vol: 'flyfish', Cnc: 'crab', Sgr: 'archer' };
for (const c of CONS88) if (BODY_OF[c.id]) c.body = BODY_OF[c.id];
CONSTELLATIONS.push(...CONS88);
// 손으로 넣은 별도 실제 목록의 가장 가까운 별(0.5° 안)로 위치·등급·색을 맞춤
(() => {
  const n = CATALOG.length / 4, vx = new Float32Array(n), vy = new Float32Array(n), vz = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const a = (CATALOG[i * 4] / 24) * Math.PI * 2, d = (CATALOG[i * 4 + 1] * Math.PI) / 180;
    vx[i] = Math.cos(d) * Math.cos(a); vy[i] = Math.cos(d) * Math.sin(a); vz[i] = Math.sin(d);
  }
  const lim = Math.cos((0.5 * Math.PI) / 180);
  for (const id in STARS) {
    if (id in STARS88) continue;
    const s = STARS[id];
    const a = (s.ra / 24) * Math.PI * 2, d = (s.dec * Math.PI) / 180;
    const x = Math.cos(d) * Math.cos(a), y = Math.cos(d) * Math.sin(a), z = Math.sin(d);
    let best = -1, bd = lim;
    for (let i = 0; i < n; i++) { const dot = x * vx[i] + y * vy[i] + z * vz[i]; if (dot > bd) { bd = dot; best = i; } }
    if (best >= 0) { s.ra = CATALOG[best * 4]; s.dec = CATALOG[best * 4 + 1]; s.mag = CATALOG[best * 4 + 2]; s.bv = CATALOG[best * 4 + 3]; }
  }
})();
