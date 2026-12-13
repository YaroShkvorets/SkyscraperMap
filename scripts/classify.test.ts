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
