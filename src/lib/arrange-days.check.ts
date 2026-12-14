// Self-check: npx tsx src/lib/arrange-days.check.ts
import assert from 'node:assert';
import { interestsFirst, movePlace } from './arrange-days';

const days = [{ places: ['a', 'b', 'c'] }, { places: ['x'] }, { places: [] as string[] }];
const move = (fd: number, fi: number, td: number, ti: number) =>
  movePlace(days, { day: fd, index: fi }, { day: td, index: ti }).map((d) => d.places.join('')).join('|');
assert.equal(move(0, 2, 0, 0), 'cab|x|');
assert.equal(move(0, 0, 0, 2), 'bac|x|');
assert.equal(move(0, 0, 0, 3), 'bca|x|');
assert.equal(move(0, 1, 0, 1), 'abc|x|');
assert.equal(move(0, 1, 1, 0), 'ac|bx|');
assert.equal(move(1, 0, 2, 0), 'abc||x');
assert.equal(days[0].places.join(''), 'abc');

const p = (name: string, category: string | null) => ({ name, category });
const sorted = interestsFirst([{ places: [p('1', 'market'), p('2', 'falls'), p('3', null), p('4', 'falls')] }], ['falls']);
assert.equal(sorted[0].places.map((x) => x.name).join(''), '2413');
console.log('ok');
