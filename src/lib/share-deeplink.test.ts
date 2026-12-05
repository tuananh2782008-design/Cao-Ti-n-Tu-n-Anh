import test from 'node:test';
import assert from 'node:assert/strict';
import { getBinhThanhPlaces, INITIAL_BINH_THANH_FILTER } from './binh-thanh-catalog';
import {
  filterBinhThanhSessionCandidates,
  INITIAL_BT_SESSION_CRITERIA,
} from './binh-thanh-map';
import {
  inferPriceUnit,
  parseExploreDeepLink,
  parseFoodSessionDeepLink,
  serializeExploreDeepLink,
  serializeFoodSessionDeepLink,
} from './share-deeplink';

test('inferPriceUnit distinguishes group hotpot from individual student bowls and rice plates', () => {
  const hotpot = inferPriceUnit({
    categories: ['lau_nuong'],
    subcategories: ['lau'],
    rawCategory: 'Lẩu bò',
    minPriceVnd: 150000,
    maxPriceVnd: 250000,
  });
  assert.equal(hotpot.shortUnit, 'nồi / nhóm');
  assert.equal(hotpot.isGroupUnit, true);

  const noodle = inferPriceUnit({
    categories: ['bun_pho'],
    subcategories: ['pho'],
    rawCategory: 'Phở bò',
    minPriceVnd: 35000,
    maxPriceVnd: 50000,
  });
  assert.equal(noodle.shortUnit, 'tô');
  assert.equal(noodle.isGroupUnit, false);

  const drink = inferPriceUnit({
    categories: ['nuoc_uong'],
    subcategories: ['ca_phe_tra_sua'],
    rawCategory: 'Cà phê',
    minPriceVnd: 18000,
    maxPriceVnd: 35000,
  });
  assert.equal(drink.shortUnit, 'ly');
  assert.equal(drink.isGroupUnit, false);

  const rice = inferPriceUnit({
    categories: ['com'],
    subcategories: ['com_tam'],
    rawCategory: 'Cơm tấm',
    minPriceVnd: 30000,
    maxPriceVnd: 45000,
  });
  assert.equal(rice.shortUnit, 'phần');
  assert.equal(rice.isGroupUnit, false);
});

test('Explore Smart Filter Deep Link round-trips category, subcategory, quick filters, and zone', () => {
  const url = serializeExploreDeepLink(
    {
      ...INITIAL_BINH_THANH_FILTER,
      category: 'com',
      subcategory: 'com_tam',
      ultraBudgetOnly: true,
      mustTryOnly: true,
      searchQuery: 'sườn',
    },
    'ftu_d5_d2'
  );

  assert.ok(url.startsWith('/explore?'));
  const parsed = parseExploreDeepLink(url.slice('/explore'.length));
  assert.equal(parsed.hasParams, true);
  assert.equal(parsed.filter.category, 'com');
  assert.equal(parsed.filter.subcategory, 'com_tam');
  assert.equal(parsed.filter.ultraBudgetOnly, true);
  assert.equal(parsed.filter.mustTryOnly, true);
  assert.equal(parsed.filter.searchQuery, 'sườn');
  assert.equal(parsed.zoneId, 'ftu_d5_d2');
});

test('Explore Deep Link parser ignores invalid parameters safely and infers parent category from sub', () => {
  const parsed = parseExploreDeepLink('?cat=invalid&sub=com_chay&zone=unknown&price=bad');
  assert.equal(parsed.hasParams, true);
  assert.equal(parsed.filter.category, 'chay');
  assert.equal(parsed.filter.subcategory, 'com_chay');
  assert.equal(parsed.zoneId, 'all');
  assert.equal(parsed.filter.priceSegment, 'all');
});

test('Food Session Deep Link round-trips criteria and strict subcategory filtering works', () => {
  const url = serializeFoodSessionDeepLink({
    ...INITIAL_BT_SESSION_CRITERIA,
    category: 'com',
    subcategory: 'com_tam',
    maxPriceVnd: 45000,
    zoneId: 'xvnt_uvk',
    mustTryOnly: true,
  });

  const parsed = parseFoodSessionDeepLink(url.slice('/results'.length));
  assert.equal(parsed.hasParams, true);
  assert.equal(parsed.criteria.category, 'com');
  assert.equal(parsed.criteria.subcategory, 'com_tam');
  assert.equal(parsed.criteria.maxPriceVnd, 45000);
  assert.equal(parsed.criteria.zoneId, 'xvnt_uvk');
  assert.equal(parsed.criteria.mustTryOnly, true);

  const places = getBinhThanhPlaces();
  const comTamMatches = filterBinhThanhSessionCandidates(places, {
    ...INITIAL_BT_SESSION_CRITERIA,
    category: 'com',
    subcategory: 'com_tam',
  });
  assert.ok(comTamMatches.length > 0);
  assert.ok(comTamMatches.every((p) => p.subcategories.includes('com_tam')));
});
