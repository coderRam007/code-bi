export const channels = ['Direct', 'Organic search', 'Social media', 'Referral']
export const regions = ['North', 'South', 'East', 'West']
export type Order = {
  id: string
  date: string
  customer: string
  region: string
  channel: string
  sales: number
  profit: number
}
export type Dashboard = {
  empty?: boolean
  range: string
  rows: Order[]
  previous: number[]
  values: number[]
  series: { date: string; values: number[] }[]
}
export const total = (rows: Order[]) =>
  rows.reduce((sum, row) => sum + row.sales, 0)
