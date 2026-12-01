// Tile pictures for the Hands & Points page, keyed by HANDS id.
// Sets are separated by "|". Hands that depend on how you win (not on the
// tiles) have no entry and show their text example instead.
export const HAND_TILES = {
  commonHand: 'c1 c2 c3 | c4 c5 c6 | c7 c8 c9 | d2 d3 d4 | we we',
  allPungs: 'c1 c1 c1 | d5 d5 d5 | b9 b9 b9 | b7 b7 b7 | dw dw',
  mixedOneSuit: 'd1 d2 d3 | d4 d5 d6 | d7 d8 d9 | we we we | dr dr',
  pureOneSuit: 'c1 c1 | c2 c2 c2 | c3 c4 c5 | c5 c6 c7 | c7 c8 c9',
  mixedTerminals: 'c1 c1 c1 | d9 d9 d9 | b7 b8 b9 | we we we | dr dr',

  dragonPung: 'dg dg dg',
  smallThreeDragons: 'dr dr dr | dg dg dg | dw dw',
  bigThreeDragons: 'dr dr dr | dg dg dg | dw dw dw',

  seatWindPung: 'ww ww ww',
  prevailingWindPung: 'we we we',
  smallFourWinds: 'we we we | ws ws ws | ww ww ww | wn wn',
  bigFourWinds: 'we we we | ws ws ws | ww ww ww | wn wn wn | c1 c1',

  threeConcealedPungs: 'c3 c3 c3 | d6 d6 d6 | wn wn wn',
  fourConcealedPungs: 'c2 c2 c2 | d4 d4 d4 | b6 b6 b6 | b8 b8 b8 | dr dr',

  ownFlower: 'f1',
  flowerSet: 'f1 f2 f3 f4',
  allFlowers: 'f1 f2 f3 f4 | f5 f6 f7 f8',

  thirteenOrphans: 'c1 c9 d1 d9 b1 b9 we ws ww wn dr dg dw | c1',
  allHonors: 'we we we | ws ws ws | dr dr dr | dw dw dw | dg dg',
  allTerminals: 'c1 c1 c1 | c9 c9 c9 | d1 d1 d1 | b9 b9 b9 | b1 b1',
  nineGates: 'c1 c1 c1 c2 c3 c4 c5 c6 c7 c8 c9 c9 c9 | c5',
  eighteenArhats: 'c1 c1 c1 c1 | d5 d5 d5 d5 | b9 b9 b9 b9 | we we we we | dr dr',
};
