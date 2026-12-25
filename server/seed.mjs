export const channels = ['Direct', 'Organic search', 'Social media', 'Referral']
export const regions = ['North', 'South', 'East', 'West']
const customers = [
  'Maya Patel',
  'Ethan Reed',
  'Ava Wilson',
  'Noah Chen',
  'Zara Khan',
  'Arjun Rao',
  'Ella Jones',
  'Leo Park',
  'Olivia Bell',
  'Kai Davis',
  'Lily Roy',
  'Sam Brooks',
]
let seed = 71
function random() {
  seed = (seed * 16807) % 2147483647
  return seed / 2147483647
}
export const orders = Array.from({ length: 180 }, (_, day) => {
  const count = Math.round(
    17 + day / 15 + 5 * Math.sin(day * 0.68) + random() * 12,
  )
  return Array.from({ length: count }, (_, i) => {
    const r = random()
    const sales = Math.round(35 + 260 * random())
    return {
      id: 'BI-' + (10000 + day * 100 + i),
      placedAt: new Date(Date.UTC(2026, 6, 1 + day)),
      customer: customers[Math.floor(random() * customers.length)],
      region: regions[Math.floor(random() * 4)],
      channel: channels[r < 0.44 ? 0 : r < 0.72 ? 1 : r < 0.9 ? 2 : 3],
      sales,
      profit: Math.round(sales * (0.14 + random() * 0.34)),
    }
  })
})
  .flat()
  .reverse()
