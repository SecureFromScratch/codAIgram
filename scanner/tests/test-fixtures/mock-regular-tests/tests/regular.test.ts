declare function test(name: string, callback: () => void): void;
declare function it(name: string, callback: () => void): void;

function add(left: number, right: number): number {
  return left + right;
}

test('adds values through test', () => {
  add(2, 3);
});

it('adds values through it', () => {
  add(4, 5);
});
