import { useState } from 'react'
import { Button } from '../src/ui/atoms'
import type { Extension, ViewProps } from '../src/ui/host'

/** 教学规则只处理整数元，避免把试算结果写回已有的 MR 记录。 */
function fees(amount: number) {
  return { before: amount > 100 ? 0 : 8, after: amount >= 100 ? 0 : 8 }
}

/** 每行使用同一个金额向两版规则提问，突出显示有差异的运费。 */
function FeeRow({ label, amount }: { label: string; amount: number }) {
  const { before, after } = fees(amount)
  return (
    <tr data-changed={before !== after}>
      <th scope="row">{label}</th>
      <td>{amount} 元</td>
      <td>{before} 元</td>
      <td>{after} 元</td>
    </tr>
  )
}

/** 在变更门槛、手输金额和两种优惠券口径之间切换，实验始终使用内置的教学函数。 */
function ShippingLab({ cursor }: ViewProps) {
  const [amount, setAmount] = useState(100)
  const [discount, setDiscount] = useState(5)
  const [raw, setRaw] = useState('99, 100, 101')
  const { view } = cursor
  const coupon = view === 'E06'
  const sandbox = view === 'E05'
  const sweep = view === 'E04'
  const payable = Math.max(0, amount - discount)
  const candidates = sandbox
    ? raw
        .split(/[\s,，]+/)
        .filter(Boolean)
        .map(Number)
        .filter((n) => Number.isSafeInteger(n) && n >= 0)
    : sweep
      ? [amount - 1, amount, amount + 1]
      : [amount]
  return (
    <section className="freight-lab">
      {sandbox ? (
        <label>
          订单金额（整数元，用空格或逗号分隔）
          <input value={raw} onChange={(e) => setRaw(e.target.value)} />
        </label>
      ) : (
        <div className="row wrap">
          <label>
            商品金额 {amount} 元
            <input
              type="range"
              min="80"
              max="120"
              value={amount}
              onChange={(e) => setAmount(e.target.valueAsNumber)}
            />
          </label>
          {coupon ? (
            <label>
              优惠券 {discount} 元
              <input
                type="range"
                min="0"
                max="20"
                value={discount}
                onChange={(e) => setDiscount(e.target.valueAsNumber)}
              />
            </label>
          ) : (
            [99, 100, 101].map((n) => (
              <Button key={n} kind={amount === n ? 'soft' : 'border'} onClick={() => setAmount(n)}>
                {n} 元
              </Button>
            ))
          )}
        </div>
      )}
      <table>
        <thead>
          <tr>
            <th>计算依据</th>
            <th>计费金额</th>
            <th>改动前运费</th>
            <th>改动后运费</th>
          </tr>
        </thead>
        <tbody aria-live="polite">
          {coupon ? (
            <>
              <FeeRow label="按原价" amount={amount} />
              <FeeRow label="按实付" amount={payable} />
            </>
          ) : (
            candidates.map((n, i) => (
              <FeeRow key={i} label={sweep ? ['少 1 元', '当前', '多 1 元'][i]! : '商品金额'} amount={n} />
            ))
          )}
          {!candidates.length && (
            <tr>
              <td colSpan={4}>输入非负整数金额即可试算。</td>
            </tr>
          )}
        </tbody>
      </table>
      <p>
        {coupon
          ? '两种优惠券口径都可试算。实际采用哪一种，需要核对业务约定。'
          : '教学试算 · 旧版超过 100 元免运费，新版满 100 元免运费。'}
      </p>
    </section>
  )
}

export const extensions: Extension[] = [{ id: 'shipping', lab: ShippingLab, allowPreview: true }]
