import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CATEGORY_TREE,
  filterAndSortBinhThanhPlaces,
  getBinhThanhPlaces,
  INITIAL_BINH_THANH_FILTER,
} from './binh-thanh-catalog';

test('loads full Bình Thạnh dataset with valid prices, categories, and zero missing names', () => {
  const places = getBinhThanhPlaces();
  assert.ok(places.length >= 120, `expected >= 120 places, got ${places.length}`);

  for (const place of places) {
    assert.ok(place.name.length > 0);
    assert.ok(place.minPriceVnd > 0, `invalid minPriceVnd for ${place.name}`);
    assert.ok(place.maxPriceVnd >= place.minPriceVnd, `max < min for ${place.name}`);
    assert.ok(place.categories.length > 0, `missing category for ${place.name}`);
    assert.ok(place.subcategories.length > 0, `missing subcategory for ${place.name}`);
  }

  // Every Level-1 and Level-2 node in FILTER spec must return at least 1 match
  for (const node of CATEGORY_TREE) {
    const l1 = filterAndSortBinhThanhPlaces(places, {
      ...INITIAL_BINH_THANH_FILTER,
      category: node.id,
    });
    assert.ok(l1.length > 0, `Level-1 category ${node.id} must have places`);
    for (const sub of node.subcategories) {
      const l2 = filterAndSortBinhThanhPlaces(places, {
        ...INITIAL_BINH_THANH_FILTER,
        category: node.id,
        subcategory: sub.id,
      });
      assert.ok(l2.length > 0, `Level-2 subcategory ${sub.id} must have places`);
    }
  }
});

test('quick filters (Must-try, Dễ tiếp cận, Đỗ xe rộng, Giá siêu rẻ < 35k) apply strictly', () => {
  const places = getBinhThanhPlaces();

  const mustTry = filterAndSortBinhThanhPlaces(places, {
    ...INITIAL_BINH_THANH_FILTER,
    mustTryOnly: true,
  });
  assert.ok(mustTry.length > 0);
  assert.ok(mustTry.every((p) => p.mustTry !== null));

  const easyAccess = filterAndSortBinhThanhPlaces(places, {
    ...INITIAL_BINH_THANH_FILTER,
    easyAccessOnly: true,
  });
  assert.ok(easyAccess.length > 0);
  assert.ok(easyAccess.every((p) => p.locationType === 'mat_tien'));

  const wideParking = filterAndSortBinhThanhPlaces(places, {
    ...INITIAL_BINH_THANH_FILTER,
    wideParkingOnly: true,
  });
  assert.ok(wideParking.length > 0);
  assert.ok(wideParking.every((p) => p.parking === 'Rộng'));

  const ultraBudget = filterAndSortBinhThanhPlaces(places, {
    ...INITIAL_BINH_THANH_FILTER,
    ultraBudgetOnly: true,
  });
  assert.ok(ultraBudget.length > 0);
  assert.ok(ultraBudget.every((p) => p.minPriceVnd < 35000));
});

test('deep filters (price segments, taste, parking, location) and sorting work deterministically', () => {
  const places = getBinhThanhPlaces();

  const sweetSnacks = filterAndSortBinhThanhPlaces(places, {
    ...INITIAL_BINH_THANH_FILTER,
    category: 'an_vat',
    taste: 'Thiên ngọt',
    priceSegment: 'under_30k',
  });
  assert.ok(sweetSnacks.length > 0);
  assert.ok(
    sweetSnacks.every(
      (p) =>
        p.categories.includes('an_vat') &&
        p.taste === 'Thiên ngọt' &&
        p.minPriceVnd < 30000
    )
  );

  const sortedByPrice = filterAndSortBinhThanhPlaces(places, {
    ...INITIAL_BINH_THANH_FILTER,
    sortBy: 'price_asc',
  });
  for (let i = 1; i < sortedByPrice.length; i += 1) {
    assert.ok(
      sortedByPrice[i].minPriceVnd >= sortedByPrice[i - 1].minPriceVnd,
      'price_asc must be monotonically non-decreasing by minPriceVnd'
    );
  }

  const sortedByLocation = filterAndSortBinhThanhPlaces(places, {
    ...INITIAL_BINH_THANH_FILTER,
    sortBy: 'location_priority',
  });
  assert.equal(sortedByLocation[0].isNearCampusCenter, true);
  assert.equal(sortedByLocation[0].locationType, 'mat_tien');
});

test('impossible filter combination returns empty list with zero silent relaxation (MOT07)', () => {
  const places = getBinhThanhPlaces();
  const impossible = filterAndSortBinhThanhPlaces(places, {
    ...INITIAL_BINH_THANH_FILTER,
    category: 'chay',
    subcategory: 'banh_mi_chay',
    priceSegment: 'over_100k',
    wideParkingOnly: true,
  });
  assert.deepEqual(impossible, []);
});
