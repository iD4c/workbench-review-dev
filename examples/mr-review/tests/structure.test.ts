import test from 'node:test'
import assert from 'node:assert/strict'
import { cursorFor, normalizeReview, parseRoute, fragment, move, toSpec } from '../src'

test('损坏的关系只跳过对应步骤，讲解继续指向原来的数据', () => {
  const r = normalizeReview({
    id: 'tasks',
    title: '结算',
    structure: {
      nodes: [
        { id: 'a', name: 'Cart' },
        { id: 'b', name: 'Price' },
      ],
      links: [
        { from: 'a', to: 'missing' },
        { from: 'b', to: 'a', label: '小计' },
      ],
      flows: [
        {
          id: 'checkout',
          label: '结算',
          steps: [
            { from: 'missing', to: 'b', label: '金额' },
            { from: 'a', to: 'b', label: '订单' },
            { from: 'b', to: 'a', label: '运费', issue: true },
          ],
          stages: [
            { hop: 1, label: '金额' },
            { hop: 2, label: '订单' },
            { hop: 3, label: '运费' },
          ],
        },
      ],
    },
  })
  const f = r.structure!.flows[0]!
  assert.equal(r.warnings.length, 3)
  assert.equal(r.structure!.links.length, 1)
  assert.deepEqual(
    f.stages!.map((s) => [s.label, s.hop]),
    [
      ['订单', 1],
      ['运费', 2],
    ],
  )
  const c = cursorFor(r)
  assert.equal(c.view, 'structure')
  assert.equal(c.flow, 'checkout')
  assert.equal(c.hop, 2)
  assert.equal(normalizeReview(toSpec(r)).structure!.flows[0]!.stages![1]!.hop, 2)
})
test('图文、类图、时序和分享链接保留同一问题，普通补丁不猜类关系', () => {
  const r = normalizeReview({
    id: 'items',
    title: '列表',
    structure: {
      nodes: [{ id: 'a', name: 'Items' }],
      flows: ['first', 'more'].map((id) => ({
        id,
        steps: [
          { from: 'a', to: 'a', label: '读取' },
          { from: 'a', to: 'a', label: '更新' },
        ],
      })),
    },
  })
  const c = cursorFor(r, { view: 'structure', flow: 'more' })
  assert.equal(c.hop, 2)
  const d = move(r, c, { map: 'classes', symbol: 'a' })
  const parsed = parseRoute(fragment({ page: 'detail', position: d }), [r]).position!
  assert.equal(parsed.map, 'classes')
  assert.equal(parsed.symbol, 'a')
  assert.equal(parsed.flow, 'more')
  assert.equal(move(r, parsed, { map: 'sequence' }).hop, 2)
  const diff = normalizeReview({ title: '补丁', patch: 'diff --git a/a b/a' })
  assert.equal(diff.structure, undefined)
  assert.equal(cursorFor(diff).view, 'C02')
})
