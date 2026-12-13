import assert from 'node:assert/strict';
import test from 'node:test';
import { classify } from './classify.ts';

test('building lifecycle and conflicting tags', () => {
    assert.equal(classify({ 'proposed:building': 'house' })?.status, 'proposed');
    assert.equal(classify({ building: 'apartments', proposed: 'yes' })?.status, 'proposed');
    assert.equal(classify({ building: 'construction', proposed: 'yes' })?.status, 'construction');
    assert.equal(classify({ building: 'yes', construction: 'no' }), undefined);
    assert.equal(classify({ construction: 'apartments' }), undefined);
});
test('height, podium and fallback', () => {
    const part = classify({ 'construction:building:part': 'yes', 'building:min_level': '2', 'building:levels': '5', 'roof:height': '2' });
    assert.equal(part?.kind, 'part');
    assert.equal(part?.base, 6.2);
    assert.equal(part?.height, 17.5);
    assert.equal(classify({ building: 'construction', height: '100 ft' })?.height, 30.48);
    assert.equal(classify({ building: 'proposed' })?.source, 'fallback');
});
test('sites, cranes and roads', () => {
    assert.equal(classify({ landuse: 'construction' })?.kind, 'site');
    assert.equal(classify({ man_made: 'crane' })?.kind, 'crane');
    assert.equal(classify({ landuse: 'construction', construction: 'road' }), undefined);
});
test('renovation tags supersede new construction and preserve dimensions', () => {
    for (const tags of [{ construction: 'renovation' }, { construction: 'reconstruction' }, { renovation: 'yes' }]) {
        const info = classify({ building: 'public', height: '42', min_height: '6', ...tags });
        assert.equal(info?.status, 'renovation');
        assert.equal(info?.height, 42);
        assert.equal(info?.base, 6);
        assert.equal(classify(tags), undefined);
    }
    const part = classify({ 'building:part': 'office', renovation: 'yes', 'building:levels': '10' });
    assert.equal(part?.kind, 'part');
    assert.equal(part?.status, 'renovation');
    assert.equal(part?.height, 31);
    assert.equal(classify({ building: 'yes', renovation: 'no' }), undefined);
    assert.equal(classify({ highway: 'construction', construction: 'reconstruction' }), undefined);
});
