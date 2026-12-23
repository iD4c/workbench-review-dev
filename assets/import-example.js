'use strict'
// 交互样例使用的模拟批次。回执和独立提交是两种不同的证据。
const batchRows = [
  { line: 16, scenario: 'first', attempts: ['成功'], commits: ['W-16'] },
  { line: 17, scenario: 'retry', attempts: ['等待超时', '成功'], commits: ['W-17a', 'W-17b'] },
  { line: 18, scenario: 'rejected', attempts: ['拒绝写入'], commits: [] }
]

function summarizeWrites(rows) {
  const count = rows.reduce((total, row) => total + row.attempts.length, 0)
  return {
    caption: rows.length + ' 行 · ' + count + ' 次尝试',
    output: rows.map(r => '第 ' + r.line + ' 行 · ' + r.attempts.join(' → ')).join('\n'),
    evidence: 'attempts · B-07\n' + rows.map(r => r.line + ' × ' + r.attempts.length).join('　')
  }
}

function describeAttempt(row, index) {
  const result = row.attempts[index]
  return {
    title: result || '不适用',
    output: result || '未安排重试',
    rule: result === '等待超时' ? '调用方没有及时收到回执。首次写入是否生效，要查提交记录。' :
      result ? '本例仅对超时任务重试一次。' : '首次写入已有明确结果，按本例规则不再重试。',
    evidence: result ? 'attempts · B-07 / ' + row.line + ' / ' + (index + 1) : 'retryPolicy · timeout only'
  }
}

function compareCommits(row, column) {
  const receipt = row.attempts.at(-1)
  const count = row.commits.length
  return {
    title: column ? count + ' 次提交' : receipt,
    output: '最终回执为' + receipt + '，有 ' + count + ' 条独立提交。',
    rule: count > 1 ? '同一原始行对应两个不同的有效写入编号。本例要求每行最多写入一次，因此第 ' + row.line + ' 行重复写入。' :
      '本例提供完整提交清单。清单不完整时应当标记未知。',
    evidence: 'receipts · ' + row.attempts.join(' → ') + '\ncommits · ' + (row.commits.join(', ') || '无')
  }
}
